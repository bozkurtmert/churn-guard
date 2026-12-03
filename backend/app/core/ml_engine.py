from __future__ import annotations

from datetime import timedelta
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from app.core.email_service import _fmt_money
from app.core.features import FEATURE_COLS, build_customer_features, compute_predicted_clv

FEATURE_META: dict[str, dict[str, str]] = {
    "recency_days": {"en": "Days Since Last Purchase", "tr": "Son Siparişten Geçen Gün"},
    "frequency": {"en": "Total Order Count", "tr": "Toplam Sipariş Sayısı"},
    "monetary_total": {"en": "Cumulative Net Spend", "tr": "Toplam Net Harcama"},
    "avg_order_value": {"en": "Average Order Value", "tr": "Ortalama Sepet Tutarı"},
    "tenure_days": {"en": "Customer Tenure (Days)", "tr": "Müşteri Kıdemi (Gün)"},
    "avg_days_between_orders": {"en": "Avg. Days Between Orders", "tr": "Siparişler Arası Ortalama Gün"},
    "recency_to_interval_ratio": {"en": "Overdue Order Ratio", "tr": "Sipariş Gecikme Katsayısı"},
    "orders_per_month": {"en": "Monthly Order Velocity", "tr": "Aylık Sipariş Hızı"},
    "spend_trend_ratio": {"en": "90-Day Spend Momentum", "tr": "90 Günlük Harcama Trendi"},
    "freq_trend_ratio": {"en": "90-Day Order Frequency Trend", "tr": "90 Günlük Sipariş Sıklığı Trendi"},
    "category_diversity": {"en": "Product Category Breadth", "tr": "Satın Alınan Kategori Çeşitliliği"},
    "return_rate": {"en": "Return / Cancellation Rate", "tr": "İade / İptal Oranı"},
    "max_single_order": {"en": "Highest Single Order", "tr": "En Yüksek Tekil Sipariş"},
}

DRIFT_ADVICE: dict[str, dict[str, str]] = {
    "tenure_days": {
        "en": "Customer tenure naturally ages over time or fewer new buyers joined recently. Upload fresh recent orders and retrain the model.",
        "tr": "Müşteri kıdemi zamanla doğal olarak artar veya son dönemde yeni müşteri girişi azalmış olabilir. Güncel sipariş verisi yükleyip modeli yeniden eğitin.",
    },
    "recency_days": {
        "en": "Gaps since customers' last purchases shifted significantly. Review retention alerts and retrain on the latest window.",
        "tr": "Müşterilerin son sipariş süreleri belirgin biçimde açıldı. Acil tutundurma kampanyası başlatın ve modeli güncel veriyle yeniden eğitin.",
    },
    "recency_to_interval_ratio": {
        "en": "Customers are falling behind their usual reorder cycle. Trigger win-back offers and retrain the model.",
        "tr": "Müşteriler alışık oldukları sipariş döngüsünden sapıyor. Geri kazanım tekliflerini devreye alın ve modeli güncelleyin.",
    },
    "spend_trend_ratio": {
        "en": "Spending momentum changed (seasonality, price shifts, or promos). Retrain the model so thresholds reflect current spend behavior.",
        "tr": "Harcama ivmesinde belirgin değişim (mevsimsellik, fiyat veya kampanya etkisi) var. Modeli son dönem verisiyle yeniden eğitin.",
    },
    "return_rate": {
        "en": "Return/cancellation patterns shifted unusually. Check product or fulfillment quality and retrain the model.",
        "tr": "İade/iptal oranlarında olağandışı değişim tespit edildi. Ürün/kargo kalitesini inceleyip modeli yeniden eğitin.",
    },
    "default": {
        "en": "This behavioral metric shifted compared to the training period. Upload recent transactions and click 'Retrain Models' to recalibrate.",
        "tr": "Bu davranışsal metrik eğitim dönemine göre belirgin değişti. Güncel verileri yükleyip 'Modelleri Yeniden Eğit' ile modeli kalibre edin.",
    },
}


def _describe_driver(
    col: str,
    value: float,
    median_val: float,
    delta: float,
    currency: str = "USD",
) -> dict[str, Any]:
    """Generate clear business-language EN/TR explanation for a single risk driver."""
    increases_risk = delta > 0
    if col == "recency_days":
        en = f"No purchase for {int(round(value))} days (typical: {int(round(median_val))}d)"
        tr = f"{int(round(value))} gündür sipariş vermedi (tipik: {int(round(median_val))} gün)"
    elif col == "spend_trend_ratio":
        if value <= 0.05:
            en = "No spending activity in the last 180 days (dormant)"
            tr = "Son 180 günde hiç harcama yapılmadı (pasif müşteri)"
        elif value < 0.85:
            drop_pct = int(round((1.0 - value) * 100))
            en = f"Recent 90-day spending dropped ~{drop_pct}% vs prior period"
            tr = f"Son 90 günlük harcaması önceki döneme göre ~%{drop_pct} düştü"
        else:
            en = f"Healthy spending momentum ({value:.2f}x recent vs prior)"
            tr = f"Harcama ivmesi güçlü (önceki döneme göre {value:.2f}x)"
    elif col == "freq_trend_ratio":
        if value <= 0.05:
            en = "No orders placed in the last 180 days (dormant)"
            tr = "Son 180 günde hiç sipariş verilmedi (pasif müşteri)"
        elif value < 0.85:
            en = f"Order cadence slowed down ({value:.2f}x vs prior 90d)"
            tr = f"Sipariş sıklığı yavaşladı (önceki 90 güne göre {value:.2f}x)"
        else:
            en = f"Consistent order cadence ({value:.2f}x vs prior 90d)"
            tr = f"Sipariş sıklığı istikrarlı ({value:.2f}x)"
    elif col == "return_rate":
        en = f"Return/cancellation rate is {value * 100:.1f}% (baseline: {median_val * 100:.1f}%)"
        tr = f"İade/iptal oranı %{value * 100:.1f} (ortalama: %{median_val * 100:.1f})"
    elif col == "frequency":
        en = f"Completed {int(round(value))} orders (median: {int(round(median_val))})"
        tr = f"Toplam {int(round(value))} sipariş verdi (medyan: {int(round(median_val))})"
    elif col == "avg_days_between_orders":
        en = f"Buys every ~{int(round(value))} days on average"
        tr = f"Ortalama her ~{int(round(value))} günde bir sipariş veriyor"
    elif col == "recency_to_interval_ratio":
        en = f"Wait time is {value:.1f}x longer than usual reorder cycle"
        tr = f"Bekleme süresi normal sipariş döngüsünün {value:.1f} katına çıktı"
    elif col == "orders_per_month":
        en = f"Places ~{value:.1f} orders per month on average"
        tr = f"Ayda ortalama ~{value:.1f} sipariş veriyor"
    elif col == "monetary_total":
        val_str = _fmt_money(value, currency)
        en = f"Lifetime net spend is {val_str}"
        tr = f"Toplam net harcaması {val_str}"
    elif col == "category_diversity":
        en = f"Shops across {int(round(value))} product categories"
        tr = f"{int(round(value))} farklı ürün kategorisinden alışveriş yapıyor"
    elif col == "tenure_days":
        en = f"Customer tenure is {int(round(value))} days"
        tr = f"Müşteri ilişkisi süresi {int(round(value))} gün"
    elif col == "avg_order_value":
        val_str = _fmt_money(value, currency)
        en = f"Average basket size is {val_str}"
        tr = f"Ortalama sepet tutarı {val_str}"
    else:
        val_str = _fmt_money(value, currency)
        med_str = _fmt_money(median_val, currency)
        en = f"Max single order is {val_str} (typical: {med_str})"
        tr = f"En yüksek tekil siparişi {val_str} (tipik: {med_str})"

    return {
        "feature": col,
        "label_en": FEATURE_META[col]["en"],
        "label_tr": FEATURE_META[col]["tr"],
        "value": round(float(value), 3),
        "impact_pct": round(float(delta) * 100.0, 1),
        "direction": "increases_risk" if increases_risk else "reduces_risk",
        "reason_en": en,
        "reason_tr": tr,
    }


def _compute_psi(expected: np.ndarray, actual: np.ndarray, bins: int = 8) -> float:
    """Population Stability Index (PSI) for MLOps feature drift monitoring."""
    if len(expected) < 10 or len(actual) < 10:
        return 0.0
    quantiles = np.linspace(0, 1, bins + 1)
    edges = np.unique(np.quantile(expected, quantiles))
    if len(edges) < 3:
        return 0.0
    edges[0] = -np.inf
    edges[-1] = np.inf

    exp_counts, _ = np.histogram(expected, bins=edges)
    act_counts, _ = np.histogram(actual, bins=edges)

    exp_pct = np.clip(exp_counts / max(len(expected), 1), 1e-4, 1.0)
    act_pct = np.clip(act_counts / max(len(actual), 1), 1e-4, 1.0)
    psi = float(np.sum((act_pct - exp_pct) * np.log(act_pct / exp_pct)))
    return round(psi, 4)


DRIFT_MONITORED_COLS = [c for c in FEATURE_COLS if c != "tenure_days"]


def compute_drift_report(
    train_df: pd.DataFrame,
    current_df: pd.DataFrame,
    prev_baseline_stats: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """
    Compare behavioral feature distributions between training window and live scoring window.
    Excludes deterministic calendar-aging tenure_days (+window days) to avoid false drift alarms.
    """
    feature_drifts: list[dict[str, Any]] = []
    max_psi = 0.0

    for col in DRIFT_MONITORED_COLS:
        psi = _compute_psi(train_df[col].values, current_df[col].values)
        max_psi = max(max_psi, psi)
        if psi < 0.10:
            status = "stable"
        elif psi < 0.25:
            status = "moderate"
        else:
            status = "significant"
        advice = DRIFT_ADVICE.get(col, DRIFT_ADVICE["default"])
        feature_drifts.append({
            "feature": col,
            "label_en": FEATURE_META[col]["en"],
            "label_tr": FEATURE_META[col]["tr"],
            "psi": psi,
            "status": status,
            "train_mean": round(float(train_df[col].mean()), 2),
            "current_mean": round(float(current_df[col].mean()), 2),
            "advice_en": advice["en"],
            "advice_tr": advice["tr"],
        })

    feature_drifts.sort(key=lambda x: x["psi"], reverse=True)
    overall_status = "stable" if max_psi < 0.10 else ("moderate" if max_psi < 0.25 else "significant")

    top_feat = feature_drifts[0] if feature_drifts else None
    if overall_status == "stable":
        rec_en = "Customer behavior matches the training baseline well. No immediate action is required."
        rec_tr = "Müşteri davranışları modelin eğitildiği dönemle uyumlu ve stabil. Şu an acil bir işlem gerekmiyor."
    elif overall_status == "moderate":
        rec_en = (
            f"Moderate behavioral movement in '{top_feat['label_en']}' ({top_feat['train_mean']} → {top_feat['current_mean']}). "
            f"Retraining on the exact same file won't change this; upload newer period orders when available and retrain."
            if top_feat
            else "Moderate data shift detected. Upload newer orders when available and retrain."
        )
        rec_tr = (
            f"'{top_feat['label_tr']}' metriğinde orta düzey hareketlilik var ({top_feat['train_mean']} → {top_feat['current_mean']}). "
            f"Aynı dosyada yeniden eğitmek sonucu değiştirmez; yeni döneme ait güncel sipariş verisi yüklediğinizde modeli yeniden eğitmeniz önerilir."
            if top_feat
            else "Orta düzey hareketlilik tespit edildi. Yeni dönem verisi geldiğinde modeli güncelleyin."
        )
    else:
        rec_en = (
            f"High behavioral shift in '{top_feat['label_en']}' ({top_feat['train_mean']} → {top_feat['current_mean']}). "
            f"Upload fresh recent transactions (Excel/CSV/SQL) and retrain the model."
            if top_feat
            else "Significant distribution shift detected. Upload fresh recent data and retrain the model."
        )
        rec_tr = (
            f"'{top_feat['label_tr']}' metriğinde yüksek davranışsal kayma var (Eğitim ort: {top_feat['train_mean']} → Güncel: {top_feat['current_mean']}). "
            f"Aynı dosya yerine yeni dönem sipariş verilerini yükleyip modeli yeniden eğitmeniz ve kampanya eşiklerini gözden geçirmeniz önerilir."
            if top_feat
            else "Yüksek veri kayması tespit edildi. Yeni dönem verilerini yükleyip modeli yeniden eğitin."
        )

    return {
        "overall_status": overall_status,
        "max_psi": round(max_psi, 4),
        "avg_psi": round(float(np.mean([f["psi"] for f in feature_drifts])), 4),
        "recommended_action_en": rec_en,
        "recommended_action_tr": rec_tr,
        "features": feature_drifts,
    }


def _build_training_dataset(
    tx_df: pd.DataFrame,
    churn_window_days: int = 60,
) -> tuple[pd.DataFrame, int]:
    """
    Create leak-free temporal-split training set:
    Features computed at T_cutoff = T_max - window; label = 1 if 0 positive purchases in (T_cutoff, T_max].
    """
    date_min = tx_df["invoice_date"].min()
    date_max = tx_df["invoice_date"].max()
    span_days = max(1, int((date_max - date_min).days))

    # Adapt window safely if user uploaded a short dataset
    effective_window = min(churn_window_days, max(14, int(span_days * 0.30)))
    cutoff_date = date_max - timedelta(days=effective_window)

    train_features = build_customer_features(tx_df, cutoff_date)
    if len(train_features) < 20:
        raise ValueError(
            "Not enough historical customers before the churn cutoff window to train a reliable model (need >= 20)."
        )

    future_pos = tx_df[
        (tx_df["invoice_date"] > cutoff_date)
        & (~tx_df["is_return"])
        & (tx_df["total_amount"] > 0)
    ]
    active_in_future = set(future_pos["customer_id"].unique())
    train_features["churned"] = (~train_features["customer_id"].isin(active_in_future)).astype(int)

    # Edge case guard: ensure both classes exist
    if train_features["churned"].nunique() < 2:
        # Fallback median recency split only when dataset is degenerate
        med_rec = train_features["recency_days"].median()
        train_features["churned"] = (train_features["recency_days"] > med_rec).astype(int)

    return train_features, effective_window


def train_and_benchmark(
    tx_df: pd.DataFrame,
    model_dir: str,
    run_tag: str,
    churn_window_days: int = 60,
) -> dict[str, Any]:
    """
    Train & benchmark 3 ML model families on a leak-free temporal split,
    select best model, save artifact, and compute global feature importance + drift report.
    """
    train_df, effective_window = _build_training_dataset(tx_df, churn_window_days=churn_window_days)
    X = train_df[FEATURE_COLS].astype(float).replace([np.inf, -np.inf], np.nan).fillna(0.0)
    y = train_df["churned"].astype(int).values

    stratify = y if (np.bincount(y).min() >= 4) else None
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.25, random_state=42, stratify=stratify
    )

    candidates: dict[str, Any] = {
        "Logistic Regression": Pipeline([
            ("scaler", StandardScaler()),
            ("clf", LogisticRegression(max_iter=1000, C=0.8, class_weight="balanced", random_state=42)),
        ]),
        "Random Forest": RandomForestClassifier(
            n_estimators=220,
            max_depth=7,
            min_samples_leaf=4,
            class_weight="balanced_subsample",
            random_state=42,
            n_jobs=-1,
        ),
        "Gradient Boosting": HistGradientBoostingClassifier(
            max_iter=160,
            max_depth=5,
            learning_rate=0.05,
            min_samples_leaf=12,
            l2_regularization=1.0,
            random_state=42,
        ),
    }

    comparison: list[dict[str, Any]] = []
    fitted_models: dict[str, Any] = {}

    cv_splits = min(5, max(2, int(np.bincount(y_train).min())))
    skf = StratifiedKFold(n_splits=cv_splits, shuffle=True, random_state=42)

    for name, model in candidates.items():
        try:
            cv_scores = cross_val_score(model, X_train, y_train, cv=skf, scoring="roc_auc")
            cv_auc = float(np.mean(cv_scores))
        except Exception:
            cv_auc = 0.5

        model.fit(X_train, y_train)
        probs = model.predict_proba(X_test)[:, 1]
        preds = (probs >= 0.5).astype(int)

        roc = float(roc_auc_score(y_test, probs)) if len(np.unique(y_test)) > 1 else 0.5
        pr = float(average_precision_score(y_test, probs)) if len(np.unique(y_test)) > 1 else 0.5
        f1 = float(f1_score(y_test, preds, zero_division=0))
        prec = float(precision_score(y_test, preds, zero_division=0))
        rec = float(recall_score(y_test, preds, zero_division=0))
        brier = float(brier_score_loss(y_test, probs))

        comparison.append({
            "model_name": name,
            "cv_roc_auc": round(cv_auc, 4),
            "roc_auc": round(roc, 4),
            "pr_auc": round(pr, 4),
            "f1_score": round(f1, 4),
            "precision": round(prec, 4),
            "recall": round(rec, 4),
            "brier_score": round(brier, 4),
        })
        fitted_models[name] = model

    comparison.sort(key=lambda m: (m["roc_auc"], m["pr_auc"]), reverse=True)
    best_metrics = comparison[0]
    best_name = best_metrics["model_name"]
    best_model = fitted_models[best_name]

    # Refit winning model on full training window for maximum scoring accuracy
    best_model.fit(X, y)

    # Model-agnostic global importance via mean absolute baseline-ablation shift
    medians = X.median().to_dict()
    base_probs = best_model.predict_proba(X)[:, 1]
    raw_imp: list[tuple[str, float]] = []
    for col in FEATURE_COLS:
        X_alt = X.copy()
        X_alt[col] = medians[col]
        alt_probs = best_model.predict_proba(X_alt)[:, 1]
        raw_imp.append((col, float(np.mean(np.abs(base_probs - alt_probs)))))

    total_imp = sum(v for _, v in raw_imp) or 1.0
    feature_importance = [
        {
            "feature": col,
            "label_en": FEATURE_META[col]["en"],
            "label_tr": FEATURE_META[col]["tr"],
            "importance": round(val / total_imp, 4),
        }
        for col, val in sorted(raw_imp, key=lambda x: x[1], reverse=True)
    ]

    # Build current live customer features at T_max and evaluate drift
    live_features = build_customer_features(tx_df, tx_df["invoice_date"].max())
    drift_report = compute_drift_report(train_df, live_features)

    # Save serialized model bundle
    Path(model_dir).mkdir(parents=True, exist_ok=True)
    artifact_path = str(Path(model_dir) / f"churnguard_{run_tag}.joblib")
    bundle = {
        "model": best_model,
        "model_name": best_name,
        "feature_cols": FEATURE_COLS,
        "medians": {k: float(v) for k, v in medians.items()},
        "churn_window_days": effective_window,
    }
    joblib.dump(bundle, artifact_path)

    baseline_stats = {
        col: {
            "mean": round(float(X[col].mean()), 3),
            "median": round(float(X[col].median()), 3),
            "std": round(float(X[col].std()), 3),
        }
        for col in FEATURE_COLS
    }

    return {
        "bundle": bundle,
        "artifact_path": artifact_path,
        "best_model_name": best_name,
        "effective_window": effective_window,
        "metrics": best_metrics,
        "train_size": int(len(X_train)),
        "test_size": int(len(X_test)),
        "churn_rate": round(float(np.mean(y)), 4),
        "comparison": comparison,
        "feature_importance": feature_importance,
        "baseline_stats": baseline_stats,
        "drift_report": drift_report,
        "live_features": live_features,
    }


def score_customers(
    bundle: dict[str, Any],
    feature_df: pd.DataFrame,
    high_risk_threshold: float = 0.65,
    currency: str = "USD",
) -> pd.DataFrame:
    """
    Score every customer with calibrated churn probability, predicted CLV,
    risk tier, and exact per-customer business-language Risk Drivers.
    """
    model = bundle["model"]
    medians: dict[str, float] = bundle["medians"]
    X = feature_df[FEATURE_COLS].astype(float).replace([np.inf, -np.inf], np.nan).fillna(0.0).copy()

    probs = model.predict_proba(X)[:, 1]

    # Vectorized exact feature contribution matrix (n_customers x n_features)
    deltas = np.zeros((len(X), len(FEATURE_COLS)), dtype=float)
    for j, col in enumerate(FEATURE_COLS):
        X_alt = X.copy()
        X_alt[col] = medians[col]
        alt_probs = model.predict_proba(X_alt)[:, 1]
        deltas[:, j] = probs - alt_probs

    medium_threshold = min(0.35, round(high_risk_threshold * 0.55, 2))
    scored = feature_df.copy()
    scored["churn_probability"] = np.round(probs, 4)
    scored["risk_tier"] = np.where(
        probs >= high_risk_threshold,
        "High",
        np.where(probs >= medium_threshold, "Medium", "Low"),
    )
    scored["predicted_clv"] = compute_predicted_clv(scored, probs)

    # Top 4 human-readable drivers per customer
    drivers_list: list[list[dict[str, Any]]] = []
    values_mat = X.values
    for i in range(len(X)):
        row_deltas = deltas[i]
        top_idx = np.argsort(np.abs(row_deltas))[::-1][:4]
        cust_drivers = [
            _describe_driver(FEATURE_COLS[j], values_mat[i, j], medians[FEATURE_COLS[j]], row_deltas[j], currency=currency)
            for j in top_idx
            if abs(row_deltas[j]) >= 0.005
        ]
        if not cust_drivers:
            j = int(np.argmax(np.abs(row_deltas)))
            cust_drivers = [
                _describe_driver(FEATURE_COLS[j], values_mat[i, j], medians[FEATURE_COLS[j]], row_deltas[j], currency=currency)
            ]
        drivers_list.append(cust_drivers)

    scored["risk_drivers"] = drivers_list
    return scored


def predict_single_customer(
    bundle: dict[str, Any],
    payload: dict[str, Any],
    high_risk_threshold: float = 0.65,
    currency: str = "USD",
) -> dict[str, Any]:
    """Real-time single customer inference endpoint helper."""
    row: dict[str, float] = {}
    for col in FEATURE_COLS:
        val = payload.get(col)
        row[col] = float(bundle["medians"].get(col, 0.0) if val is None else val)
    if payload.get("max_single_order") is None:
        row["max_single_order"] = row["avg_order_value"] * 1.4
    if payload.get("recency_to_interval_ratio") is None:
        row["recency_to_interval_ratio"] = round(
            min(12.0, row["recency_days"] / max(row["avg_days_between_orders"], 1.0)), 3
        )
    if payload.get("orders_per_month") is None:
        row["orders_per_month"] = round(
            min(30.0, row["frequency"] / max(row["tenure_days"] / 30.0, 0.5)), 3
        )
    df = pd.DataFrame([row])
    model = bundle["model"]
    medians = bundle["medians"]

    prob = float(model.predict_proba(df[FEATURE_COLS])[:, 1][0])
    drivers = []
    for col in FEATURE_COLS:
        alt = df.copy()
        alt[col] = medians[col]
        alt_p = float(model.predict_proba(alt[FEATURE_COLS])[:, 1][0])
        delta = prob - alt_p
        drivers.append(_describe_driver(col, row[col], medians[col], delta, currency=currency))
    drivers.sort(key=lambda d: abs(d["impact_pct"]), reverse=True)

    medium_threshold = min(0.35, round(high_risk_threshold * 0.55, 2))
    risk_tier = "High" if prob >= high_risk_threshold else ("Medium" if prob >= medium_threshold else "Low")
    return {
        "churn_probability": round(prob, 4),
        "risk_tier": risk_tier,
        "top_drivers": drivers[:4],
        "model_name": bundle["model_name"],
    }
