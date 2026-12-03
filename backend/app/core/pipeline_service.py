from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import pandas as pd
from sqlalchemy.orm import Session

from app.config import settings
from app.core.features import build_customer_features
from app.core.ingestion import normalize_and_validate
from app.core.ml_engine import score_customers, train_and_benchmark
from app.core.retention import assign_priority_quadrants, build_default_action, simulate_retention_roi
from app.core.security import hash_password
from app.data.generator import generate_realistic_retail_dataset
from app.models import Campaign, CustomerScore, DatasetUpload, ModelRun, SmtpConfig, Transaction, User, WorkspaceConfig

DEFAULT_SEGMENT_LABELS_EN: dict[str, str] = {
    "Champions": "Champions",
    "Loyal Customers": "Loyal Customers",
    "Potential Loyalists": "Potential Loyalists",
    "Cant Lose Them": "Can't Lose Them",
    "At Risk": "At Risk",
    "Need Attention": "Need Attention",
    "Hibernating": "Hibernating",
}

DEFAULT_SEGMENT_LABELS_TR: dict[str, str] = {
    "Champions": "Şampiyon Müşteriler",
    "Loyal Customers": "Sadık Müşteriler",
    "Potential Loyalists": "Potansiyel Sadıklar",
    "Cant Lose Them": "Kaybedilmemesi Gerekenler",
    "At Risk": "Risk Altında",
    "Need Attention": "İlgi Gerektirenler",
    "Hibernating": "Uykudaki Müşteriler",
}

DEFAULT_QUADRANT_LABELS_EN: dict[str, str] = {
    "vip_rescue": "VIP Rescue",
    "automated_winback": "Automated Win-Back",
    "loyalty_reward": "Loyalty Perks",
    "low_priority": "Organic Nurture",
}

DEFAULT_QUADRANT_LABELS_TR: dict[str, str] = {
    "vip_rescue": "Acil VIP Kurtarma",
    "automated_winback": "Otomatik Geri Kazanım",
    "loyalty_reward": "Sadakat Ayrıcalığı",
    "low_priority": "Organik İletişim",
}

SEGMENT_LABEL_PRESETS: dict[str, dict[str, str]] = {
    "en": DEFAULT_SEGMENT_LABELS_EN,
    "tr": DEFAULT_SEGMENT_LABELS_TR,
    "de": {
        "Champions": "Champions",
        "Loyal Customers": "Treue Kunden",
        "Potential Loyalists": "Potenzielle Stammkunden",
        "Cant Lose Them": "Unverzichtbare Kunden",
        "At Risk": "Abwanderungsgefährdet",
        "Need Attention": "Brauchen Aufmerksamkeit",
        "Hibernating": "Inaktiv",
    },
    "fr": {
        "Champions": "Champions",
        "Loyal Customers": "Clients fidèles",
        "Potential Loyalists": "Fidèles potentiels",
        "Cant Lose Them": "À ne pas perdre",
        "At Risk": "À risque",
        "Need Attention": "À surveiller",
        "Hibernating": "Inactifs",
    },
    "es": {
        "Champions": "Campeones",
        "Loyal Customers": "Clientes leales",
        "Potential Loyalists": "Leales potenciales",
        "Cant Lose Them": "Imprescindibles",
        "At Risk": "En riesgo",
        "Need Attention": "Requieren atención",
        "Hibernating": "Inactivos",
    },
    "it": {
        "Champions": "Campioni",
        "Loyal Customers": "Clienti fedeli",
        "Potential Loyalists": "Potenziali fedeli",
        "Cant Lose Them": "Da non perdere",
        "At Risk": "A rischio",
        "Need Attention": "Richiedono attenzione",
        "Hibernating": "Inattivi",
    },
    "ru": {
        "Champions": "Чемпионы",
        "Loyal Customers": "Лояльные клиенты",
        "Potential Loyalists": "Потенциально лояльные",
        "Cant Lose Them": "Нельзя потерять",
        "At Risk": "В зоне риска",
        "Need Attention": "Требуют внимания",
        "Hibernating": "Спящие",
    },
    "ar": {
        "Champions": "الأبطال",
        "Loyal Customers": "العملاء الأوفياء",
        "Potential Loyalists": "أوفياء محتملون",
        "Cant Lose Them": "لا يمكن خسارتهم",
        "At Risk": "معرضون للخطر",
        "Need Attention": "يحتاجون اهتماماً",
        "Hibernating": "غير نشطين",
    },
    "zh": {
        "Champions": "核心冠军客户",
        "Loyal Customers": "忠诚客户",
        "Potential Loyalists": "潜力忠诚客户",
        "Cant Lose Them": "重点挽留客户",
        "At Risk": "高流失风险客户",
        "Need Attention": "需关注客户",
        "Hibernating": "沉睡客户",
    },
    "ja": {
        "Champions": "チャンピオン顧客",
        "Loyal Customers": "ロイヤル顧客",
        "Potential Loyalists": "潜在ロイヤル顧客",
        "Cant Lose Them": "離脱防止最優先",
        "At Risk": "離脱リスクあり",
        "Need Attention": "要注意顧客",
        "Hibernating": "休眠顧客",
    },
}

QUADRANT_LABEL_PRESETS: dict[str, dict[str, str]] = {
    "en": DEFAULT_QUADRANT_LABELS_EN,
    "tr": DEFAULT_QUADRANT_LABELS_TR,
    "de": {
        "vip_rescue": "VIP-Prioritätsrettung",
        "automated_winback": "Automatisierte Rückgewinnung",
        "loyalty_reward": "Treuevorteile",
        "low_priority": "Organische Pflege",
    },
    "fr": {
        "vip_rescue": "Sauvetage VIP prioritaire",
        "automated_winback": "Reconquête automatisée",
        "loyalty_reward": "Avantages fidélité",
        "low_priority": "Animation organique",
    },
    "es": {
        "vip_rescue": "Rescate VIP prioritario",
        "automated_winback": "Recuperación automatizada",
        "loyalty_reward": "Beneficios de lealtad",
        "low_priority": "Fidelización orgánica",
    },
    "it": {
        "vip_rescue": "Recupero VIP prioritario",
        "automated_winback": "Recupero automatico",
        "loyalty_reward": "Vantaggi fedeltà",
        "low_priority": "Relazione organica",
    },
    "ru": {
        "vip_rescue": "Приоритетное спасение VIP",
        "automated_winback": "Автовозврат",
        "loyalty_reward": "Привилегии лояльности",
        "low_priority": "Органическая рассылка",
    },
    "ar": {
        "vip_rescue": "إنقاذ كبار العملاء (VIP)",
        "automated_winback": "استعادة تلقائية",
        "loyalty_reward": "مزايا الولاء",
        "low_priority": "تواصل عضوي",
    },
    "zh": {
        "vip_rescue": "VIP 优先挽回",
        "automated_winback": "自动挽回触达",
        "loyalty_reward": "忠诚礼遇",
        "low_priority": "常规运营培育",
    },
    "ja": {
        "vip_rescue": "VIP 緊急フォロー",
        "automated_winback": "自動復帰施策",
        "loyalty_reward": "ロイヤル特典",
        "low_priority": "通常ナーチャリング",
    },
}


def get_or_create_workspace_config(db: Session) -> WorkspaceConfig:
    cfg = db.query(WorkspaceConfig).order_by(WorkspaceConfig.id.asc()).first()
    if cfg is None:
        cfg = WorkspaceConfig(
            company_name="ChurnGuard Workspace",
            default_language="en",
            currency="USD",
            setup_completed=False,
            segment_labels_json=json.dumps(DEFAULT_SEGMENT_LABELS_EN),
            quadrant_labels_json=json.dumps(DEFAULT_QUADRANT_LABELS_EN),
        )
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return cfg


def save_dataset_transactions(
    db: Session,
    clean_df: pd.DataFrame,
    quality_report: dict[str, Any],
    name: str,
    source_type: str,
) -> DatasetUpload:
    """Persist validated transactions and mark this dataset as active."""
    db.query(DatasetUpload).update({"is_active": False})

    upload = DatasetUpload(
        name=name,
        source_type=source_type,
        row_count=quality_report["valid_rows"],
        customer_count=quality_report["unique_customers"],
        health_score=quality_report["health_score"],
        quality_report_json=json.dumps(quality_report),
        date_min=quality_report["date_min"],
        date_max=quality_report["date_max"],
        is_active=True,
    )
    db.add(upload)
    db.flush()

    records = []
    for row in clean_df.itertuples(index=False):
        inv_dt = row.invoice_date.to_pydatetime() if hasattr(row.invoice_date, "to_pydatetime") else row.invoice_date
        records.append({
            "dataset_id": upload.id,
            "customer_id": str(row.customer_id),
            "customer_name": str(row.customer_name)[:160],
            "customer_email": str(row.customer_email)[:200],
            "invoice_id": str(row.invoice_id)[:120],
            "invoice_date": inv_dt,
            "quantity": float(row.quantity),
            "unit_price": float(row.unit_price),
            "total_amount": float(row.total_amount),
            "product_category": str(row.product_category)[:120],
            "country": str(row.country)[:80],
            "is_return": bool(row.is_return),
        })

    # Chunked bulk insert for speed and low memory footprint
    chunk_size = 2000
    for i in range(0, len(records), chunk_size):
        db.bulk_insert_mappings(Transaction, records[i : i + chunk_size])

    db.commit()
    db.refresh(upload)
    return upload


def load_dataset_dataframe(db: Session, dataset_id: int) -> pd.DataFrame:
    rows = (
        db.query(
            Transaction.customer_id,
            Transaction.customer_name,
            Transaction.customer_email,
            Transaction.invoice_id,
            Transaction.invoice_date,
            Transaction.quantity,
            Transaction.unit_price,
            Transaction.total_amount,
            Transaction.product_category,
            Transaction.country,
            Transaction.is_return,
        )
        .filter(Transaction.dataset_id == dataset_id)
        .all()
    )
    if not rows:
        return pd.DataFrame()
    df = pd.DataFrame(
        rows,
        columns=[
            "customer_id",
            "customer_name",
            "customer_email",
            "invoice_id",
            "invoice_date",
            "quantity",
            "unit_price",
            "total_amount",
            "product_category",
            "country",
            "is_return",
        ],
    )
    df["invoice_date"] = pd.to_datetime(df["invoice_date"])
    return df


def run_training_pipeline(
    db: Session,
    dataset_id: int | None = None,
    churn_window_days: int | None = None,
) -> ModelRun:
    """Train & benchmark models on target/active dataset, score all customers, and store results."""
    ws = get_or_create_workspace_config(db)
    effective_window_req = churn_window_days if churn_window_days is not None else int(ws.churn_window_days or settings.churn_window_days)
    risk_threshold = float(ws.high_risk_threshold or settings.high_risk_threshold)
    vip_clv_q = float(ws.vip_clv_percentile or 0.60)

    if dataset_id is None:
        dataset = db.query(DatasetUpload).filter(DatasetUpload.is_active.is_(True)).order_by(DatasetUpload.id.desc()).first()
    else:
        dataset = db.query(DatasetUpload).filter(DatasetUpload.id == dataset_id).first()

    if dataset is None:
        raise ValueError("No dataset found to train on.")

    tx_df = load_dataset_dataframe(db, dataset.id)
    if tx_df.empty:
        raise ValueError("Selected dataset has no transaction rows.")

    run_tag = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    result = train_and_benchmark(
        tx_df=tx_df,
        model_dir=settings.model_dir,
        run_tag=f"ds{dataset.id}_{run_tag}",
        churn_window_days=effective_window_req,
    )

    ws_currency = ws.currency or "USD"
    scored_df = score_customers(
        bundle=result["bundle"],
        feature_df=result["live_features"],
        high_risk_threshold=risk_threshold,
        currency=ws_currency,
    )
    scored_df["priority_quadrant"] = assign_priority_quadrants(
        scored_df,
        high_risk_threshold=risk_threshold,
        clv_quantile=vip_clv_q,
    )

    db.query(ModelRun).update({"is_active": False})
    metrics = result["metrics"]

    model_run = ModelRun(
        dataset_id=dataset.id,
        best_model_name=result["best_model_name"],
        churn_window_days=result["effective_window"],
        roc_auc=metrics["roc_auc"],
        pr_auc=metrics["pr_auc"],
        f1_score=metrics["f1_score"],
        precision_score=metrics["precision"],
        recall_score=metrics["recall"],
        brier_score=metrics["brier_score"],
        train_size=result["train_size"],
        test_size=result["test_size"],
        churn_rate=result["churn_rate"],
        model_comparison_json=json.dumps(result["comparison"]),
        feature_importance_json=json.dumps(result["feature_importance"]),
        baseline_stats_json=json.dumps(result["baseline_stats"]),
        drift_report_json=json.dumps(result["drift_report"]),
        artifact_path=result["artifact_path"],
        is_active=True,
    )
    db.add(model_run)
    db.flush()

    score_rows: list[dict[str, Any]] = []
    for row in scored_df.to_dict(orient="records"):
        action = build_default_action(row, currency=ws_currency)
        score_rows.append({
            "model_run_id": model_run.id,
            "customer_id": str(row["customer_id"]),
            "customer_name": str(row["customer_name"])[:160],
            "customer_email": str(row["customer_email"])[:200],
            "country": str(row["country"])[:80],
            "favorite_category": str(row["favorite_category"])[:120],
            "churn_probability": float(row["churn_probability"]),
            "risk_tier": str(row["risk_tier"]),
            "rfm_segment": str(row["rfm_segment"]),
            "priority_quadrant": str(row["priority_quadrant"]),
            "recency_days": float(row["recency_days"]),
            "frequency": int(row["frequency"]),
            "monetary_total": float(row["monetary_total"]),
            "avg_order_value": float(row["avg_order_value"]),
            "predicted_clv": float(row["predicted_clv"]),
            "return_rate": float(row["return_rate"]),
            "spend_trend_ratio": float(row["spend_trend_ratio"]),
            "tenure_days": float(row["tenure_days"]),
            "risk_drivers_json": json.dumps(row["risk_drivers"]),
            "recommended_action_json": json.dumps(action),
            "last_purchase_date": row.get("last_purchase_date"),
        })

    db.bulk_insert_mappings(CustomerScore, score_rows)
    db.query(CustomerScore).filter(CustomerScore.model_run_id != model_run.id).delete(synchronize_session=False)
    db.commit()
    db.refresh(model_run)
    _prune_old_model_artifacts(db, keep_latest=5)
    return model_run


def _prune_old_model_artifacts(db: Session, keep_latest: int = 5) -> None:
    """Remove old inactive .joblib files beyond the most recent N runs."""
    runs = db.query(ModelRun).order_by(ModelRun.id.desc()).all()
    if len(runs) <= keep_latest:
        return
    keep_paths = {r.artifact_path for r in runs[:keep_latest] if r.artifact_path}
    active_paths = {r.artifact_path for r in runs if r.is_active and r.artifact_path}
    keep_paths |= active_paths
    for r in runs[keep_latest:]:
        if r.artifact_path and r.artifact_path not in keep_paths:
            p = Path(r.artifact_path)
            try:
                if p.exists():
                    p.unlink()
            except OSError:
                pass


def rescore_active_model_run(db: Session) -> ModelRun | None:
    """
    Re-score all customers on the active model run using updated workspace
    risk/VIP thresholds without altering ML model weights.
    """
    run = get_active_model_run(db)
    if run is None:
        return None
    _, bundle = get_active_bundle(db)
    tx_df = load_dataset_dataframe(db, run.dataset_id)
    if tx_df.empty:
        return None

    ws = get_or_create_workspace_config(db)
    risk_threshold = float(ws.high_risk_threshold or settings.high_risk_threshold)
    vip_clv_q = float(ws.vip_clv_percentile or 0.60)
    ws_currency = ws.currency or "USD"

    live_features = build_customer_features(tx_df, tx_df["invoice_date"].max())
    scored_df = score_customers(
        bundle=bundle,
        feature_df=live_features,
        high_risk_threshold=risk_threshold,
        currency=ws_currency,
    )
    scored_df["priority_quadrant"] = assign_priority_quadrants(
        scored_df,
        high_risk_threshold=risk_threshold,
        clv_quantile=vip_clv_q,
    )

    score_rows: list[dict[str, Any]] = []
    for row in scored_df.to_dict(orient="records"):
        action = build_default_action(row, currency=ws_currency)
        score_rows.append({
            "model_run_id": run.id,
            "customer_id": str(row["customer_id"]),
            "customer_name": str(row["customer_name"])[:160],
            "customer_email": str(row["customer_email"])[:200],
            "country": str(row["country"])[:80],
            "favorite_category": str(row["favorite_category"])[:120],
            "churn_probability": float(row["churn_probability"]),
            "risk_tier": str(row["risk_tier"]),
            "rfm_segment": str(row["rfm_segment"]),
            "priority_quadrant": str(row["priority_quadrant"]),
            "recency_days": float(row["recency_days"]),
            "frequency": int(row["frequency"]),
            "monetary_total": float(row["monetary_total"]),
            "avg_order_value": float(row["avg_order_value"]),
            "predicted_clv": float(row["predicted_clv"]),
            "return_rate": float(row["return_rate"]),
            "spend_trend_ratio": float(row["spend_trend_ratio"]),
            "tenure_days": float(row["tenure_days"]),
            "risk_drivers_json": json.dumps(row["risk_drivers"]),
            "recommended_action_json": json.dumps(action),
            "last_purchase_date": row.get("last_purchase_date"),
        })

    db.query(CustomerScore).filter(CustomerScore.model_run_id == run.id).delete(synchronize_session=False)
    db.bulk_insert_mappings(CustomerScore, score_rows)
    db.commit()
    db.refresh(run)
    return run


_BUNDLE_CACHE: dict[tuple[int, str], dict[str, Any]] = {}


def get_active_model_run(db: Session) -> ModelRun | None:
    return db.query(ModelRun).filter(ModelRun.is_active.is_(True)).order_by(ModelRun.id.desc()).first()


def get_active_bundle(db: Session) -> tuple[ModelRun, dict[str, Any]]:
    run = get_active_model_run(db)
    if run is None or not run.artifact_path:
        raise ValueError("No trained model available yet.")
    cache_key = (run.id, run.artifact_path)
    bundle = _BUNDLE_CACHE.get(cache_key)
    if bundle is None:
        bundle = joblib.load(run.artifact_path)
        if len(_BUNDLE_CACHE) >= 2:
            _BUNDLE_CACHE.clear()
        _BUNDLE_CACHE[cache_key] = bundle
    return run, bundle


def serialize_customer_score(row: CustomerScore) -> dict[str, Any]:
    return {
        "id": row.id,
        "customer_id": row.customer_id,
        "customer_name": row.customer_name,
        "customer_email": row.customer_email,
        "country": row.country,
        "favorite_category": row.favorite_category,
        "churn_probability": row.churn_probability,
        "risk_tier": row.risk_tier,
        "rfm_segment": row.rfm_segment,
        "priority_quadrant": row.priority_quadrant,
        "recency_days": row.recency_days,
        "frequency": row.frequency,
        "monetary_total": row.monetary_total,
        "avg_order_value": row.avg_order_value,
        "predicted_clv": row.predicted_clv,
        "return_rate": row.return_rate,
        "spend_trend_ratio": row.spend_trend_ratio,
        "tenure_days": row.tenure_days,
        "risk_drivers": json.loads(row.risk_drivers_json or "[]"),
        "recommended_action": json.loads(row.recommended_action_json or "{}"),
        "last_purchase_date": row.last_purchase_date,
    }


def get_or_create_smtp_config(db: Session) -> SmtpConfig:
    cfg = db.query(SmtpConfig).order_by(SmtpConfig.id.asc()).first()
    if cfg is None:
        cfg = SmtpConfig(
            smtp_host=settings.smtp_host,
            smtp_port=settings.smtp_port,
            username=settings.smtp_username,
            password=settings.smtp_password,
            use_tls=settings.smtp_use_tls,
            from_email=settings.smtp_from_email,
            from_name=settings.smtp_from_name,
            recipients_json=json.dumps(["ceo@company.com", "crm-lead@company.com"]),
            schedule_frequency="weekly",
            alert_threshold=0.70,
            is_configured=bool(settings.smtp_username and settings.smtp_password),
        )
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return cfg


def bootstrap_demo_environment(db: Session) -> None:
    """Seed realistic Online-Retail-II-style data, train initial model, and create starter records on first run."""
    get_or_create_workspace_config(db)
    get_or_create_smtp_config(db)

    existing = db.query(DatasetUpload).first()
    if existing is not None:
        return

    raw_df = generate_realistic_retail_dataset(n_customers=720, seed=42)
    clean_df, quality_report = normalize_and_validate(raw_df)
    upload = save_dataset_transactions(
        db=db,
        clean_df=clean_df,
        quality_report=quality_report,
        name="Online Retail II — E-Commerce Benchmark (Demo)",
        source_type="demo",
    )
    run = run_training_pipeline(db=db, dataset_id=upload.id, churn_window_days=settings.churn_window_days)

    # Seed one starter VIP Rescue campaign so Campaigns table is immediately informative
    scores = [
        serialize_customer_score(r)
        for r in db.query(CustomerScore).filter(CustomerScore.model_run_id == run.id).all()
    ]
    sim = simulate_retention_roi(
        customers=scores,
        risk_threshold=0.65,
        discount_pct=15.0,
        expected_save_rate=0.30,
        campaign_fixed_cost=300.0,
        quadrant_filter="vip_rescue",
    )
    starter_campaign = Campaign(
        name="Q4 VIP Win-Back Initiative",
        target_segment="VIP Rescue",
        risk_threshold=0.65,
        discount_pct=15.0,
        target_customer_count=sim["target_customer_count"],
        at_risk_revenue=sim["at_risk_revenue"],
        projected_saved_revenue=sim["projected_saved_revenue"],
        projected_cost=sim["total_campaign_cost"],
        projected_roi_pct=sim["projected_roi_pct"],
        message_template="Exclusive 15% VIP privilege code + complimentary express shipping for high-value accounts showing declining order frequency.",
        status="active",
    )
    db.add(starter_campaign)
    db.commit()
