from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

import numpy as np
import pandas as pd

FEATURE_COLS = [
    "recency_days",
    "frequency",
    "monetary_total",
    "avg_order_value",
    "tenure_days",
    "avg_days_between_orders",
    "recency_to_interval_ratio",
    "orders_per_month",
    "spend_trend_ratio",
    "freq_trend_ratio",
    "category_diversity",
    "return_rate",
    "max_single_order",
]


def build_customer_features(
    tx_df: pd.DataFrame,
    reference_date: datetime | pd.Timestamp,
) -> pd.DataFrame:
    """
    Build rich behavioral + RFM customer features strictly using transactions <= reference_date.
    Guarantees zero temporal target leakage.
    """
    ref_dt = pd.Timestamp(reference_date)
    hist = tx_df[tx_df["invoice_date"] <= ref_dt].copy()
    if hist.empty:
        return pd.DataFrame()

    pos = hist[~hist["is_return"] & (hist["total_amount"] > 0)].copy()
    if pos.empty:
        return pd.DataFrame()

    # Aggregate invoice-level sums first so frequency & AOV are accurate
    inv_agg = (
        pos.groupby(["customer_id", "invoice_id"], as_index=False)
        .agg(
            invoice_date=("invoice_date", "max"),
            order_total=("total_amount", "sum"),
        )
    )

    cust_inv = (
        inv_agg.groupby("customer_id")
        .agg(
            last_purchase=("invoice_date", "max"),
            first_purchase=("invoice_date", "min"),
            frequency=("invoice_id", "nunique"),
            monetary_gross=("order_total", "sum"),
            avg_order_value=("order_total", "mean"),
            max_single_order=("order_total", "max"),
        )
        .reset_index()
    )

    # Net monetary (accounting for returns) and return rate
    all_agg = (
        hist.groupby("customer_id")
        .agg(
            total_lines=("total_amount", "count"),
            return_lines=("is_return", "sum"),
            net_monetary=("total_amount", "sum"),
            category_diversity=("product_category", "nunique"),
            customer_name=("customer_name", "last"),
            customer_email=("customer_email", "last"),
            country=("country", "last"),
        )
        .reset_index()
    )

    # Favorite category per customer (by positive spend)
    fav_cat = (
        pos.groupby(["customer_id", "product_category"], as_index=False)["total_amount"]
        .sum()
        .sort_values(["customer_id", "total_amount"], ascending=[True, False])
        .drop_duplicates("customer_id")[["customer_id", "product_category"]]
        .rename(columns={"product_category": "favorite_category"})
    )

    # Behavioral velocity trends: recent 90 days vs prior 90 days before reference_date
    recent_start = ref_dt - timedelta(days=90)
    prior_start = ref_dt - timedelta(days=180)

    recent_inv = inv_agg[inv_agg["invoice_date"] > recent_start]
    prior_inv = inv_agg[(inv_agg["invoice_date"] > prior_start) & (inv_agg["invoice_date"] <= recent_start)]

    recent_stats = (
        recent_inv.groupby("customer_id")
        .agg(recent_spend=("order_total", "sum"), recent_freq=("invoice_id", "nunique"))
        .reset_index()
    )
    prior_stats = (
        prior_inv.groupby("customer_id")
        .agg(prior_spend=("order_total", "sum"), prior_freq=("invoice_id", "nunique"))
        .reset_index()
    )

    feat = cust_inv.merge(all_agg, on="customer_id", how="left")
    feat = feat.merge(fav_cat, on="customer_id", how="left")
    feat = feat.merge(recent_stats, on="customer_id", how="left")
    feat = feat.merge(prior_stats, on="customer_id", how="left")

    feat["recent_spend"] = feat["recent_spend"].fillna(0.0)
    feat["prior_spend"] = feat["prior_spend"].fillna(0.0)
    feat["recent_freq"] = feat["recent_freq"].fillna(0.0)
    feat["prior_freq"] = feat["prior_freq"].fillna(0.0)

    feat["recency_days"] = (ref_dt - feat["last_purchase"]).dt.total_seconds() / 86400.0
    feat["recency_days"] = feat["recency_days"].clip(lower=0.0).round(1)
    feat["tenure_days"] = ((ref_dt - feat["first_purchase"]).dt.total_seconds() / 86400.0).clip(lower=1.0).round(1)

    feat["monetary_total"] = feat["net_monetary"].clip(lower=0.0).round(2)
    feat["avg_order_value"] = feat["avg_order_value"].clip(lower=0.0).round(2)
    feat["max_single_order"] = feat["max_single_order"].clip(lower=0.0).round(2)

    # Inter-purchase interval & overdue velocity ratios (strong predictive signals even on shorter datasets)
    active_span = ((feat["last_purchase"] - feat["first_purchase"]).dt.total_seconds() / 86400.0).clip(lower=0.0)
    feat["avg_days_between_orders"] = np.where(
        feat["frequency"] > 1,
        (active_span / (feat["frequency"] - 1)).clip(lower=1.0, upper=365.0),
        feat["tenure_days"].clip(lower=15.0, upper=365.0),
    ).round(1)
    feat["recency_to_interval_ratio"] = (
        feat["recency_days"] / feat["avg_days_between_orders"].clip(lower=1.0)
    ).clip(0.0, 12.0).round(3)
    feat["orders_per_month"] = (
        feat["frequency"] / (feat["tenure_days"] / 30.0).clip(lower=0.5)
    ).clip(0.0, 30.0).round(3)

    # Smooth trend ratios (0.0 = dormant with zero 180d activity, 1.0 = steady, < 0.7 = slowing down, > 1.2 = growing)
    dormant_spend = (feat["recent_spend"] == 0) & (feat["prior_spend"] == 0)
    feat["spend_trend_ratio"] = np.where(
        dormant_spend,
        0.0,
        ((feat["recent_spend"] + 25.0) / (feat["prior_spend"] + 25.0)).clip(0.05, 4.0),
    ).round(3)

    dormant_freq = (feat["recent_freq"] == 0) & (feat["prior_freq"] == 0)
    feat["freq_trend_ratio"] = np.where(
        dormant_freq,
        0.0,
        ((feat["recent_freq"] + 0.5) / (feat["prior_freq"] + 0.5)).clip(0.1, 4.0),
    ).round(3)

    feat["return_rate"] = (feat["return_lines"] / feat["total_lines"].clip(lower=1)).clip(0.0, 1.0).round(4)
    feat["favorite_category"] = feat["favorite_category"].fillna("General")
    feat["customer_name"] = feat["customer_name"].fillna("Customer")
    feat["customer_email"] = feat["customer_email"].fillna("")
    feat["country"] = feat["country"].fillna("Unknown")
    feat["last_purchase_date"] = feat["last_purchase"].dt.strftime("%Y-%m-%d")

    # Assign RFM segments using quantile scoring
    feat["rfm_segment"] = _assign_rfm_segments(feat)
    return feat


def _safe_qcut_score(series: pd.Series, reverse: bool = False) -> pd.Series:
    ranks = series.rank(method="first", pct=True)
    if reverse:
        ranks = 1.0 - ranks
    bins = pd.cut(ranks, bins=[-0.01, 0.2, 0.4, 0.6, 0.8, 1.01], labels=[1, 2, 3, 4, 5])
    return bins.astype(int)


def _assign_rfm_segments(df: pd.DataFrame) -> pd.Series:
    if len(df) < 5:
        return pd.Series(["Regular"] * len(df), index=df.index)

    r_score = _safe_qcut_score(df["recency_days"], reverse=True)
    f_score = _safe_qcut_score(df["frequency"], reverse=False)
    m_score = _safe_qcut_score(df["monetary_total"], reverse=False)
    fm = (f_score + m_score) / 2.0

    segments: list[str] = []
    for r, f_m in zip(r_score, fm):
        if r >= 4 and f_m >= 4.0:
            segments.append("Champions")
        elif r >= 3 and f_m >= 3.5:
            segments.append("Loyal Customers")
        elif r >= 4 and f_m >= 2.0:
            segments.append("Potential Loyalists")
        elif r <= 2 and f_m >= 4.0:
            segments.append("Cant Lose Them")
        elif r <= 2 and f_m >= 2.5:
            segments.append("At Risk")
        elif r == 3 and f_m < 3.5:
            segments.append("Need Attention")
        else:
            segments.append("Hibernating")
    return pd.Series(segments, index=df.index)


def compute_predicted_clv(df: pd.DataFrame, churn_probs: np.ndarray) -> np.ndarray:
    """
    Estimate 12-month expected Customer Lifetime Value (CLV) combining historical
    annualized order velocity, AOV, and ML survival probability.
    """
    tenure_years = (df["tenure_days"].values / 365.0).clip(min=0.25, max=3.0)
    annual_orders = (df["frequency"].values / tenure_years).clip(min=0.5, max=40.0)
    aov = df["avg_order_value"].values.clip(min=0.0)
    survival_factor = (1.0 - 0.55 * churn_probs).clip(min=0.15, max=1.0)
    # 12-month revenue projection with realistic 35% gross margin or full GMV (we report 12M Expected Revenue/CLV)
    clv = annual_orders * aov * survival_factor
    return np.round(clv, 2)


def compute_cohort_heatmap(
    tx_df: pd.DataFrame,
    max_cohorts: int = 8,
    max_months: int = 7,
) -> list[dict[str, Any]]:
    """
    Compute monthly acquisition cohort retention matrix (% of customers returning in Month +1, +2, ...).
    """
    pos = tx_df[~tx_df["is_return"] & (tx_df["total_amount"] > 0)].copy()
    if pos.empty:
        return []

    pos["order_month"] = pos["invoice_date"].dt.to_period("M")
    first_month = pos.groupby("customer_id")["order_month"].min().rename("cohort_month")
    pos = pos.merge(first_month, on="customer_id", how="left")

    pos["month_index"] = (
        (pos["order_month"].dt.year - pos["cohort_month"].dt.year) * 12
        + (pos["order_month"].dt.month - pos["cohort_month"].dt.month)
    )

    cohort_counts = (
        pos.groupby(["cohort_month", "month_index"])["customer_id"]
        .nunique()
        .unstack(fill_value=0)
    )
    if cohort_counts.empty or 0 not in cohort_counts.columns:
        return []

    # Take most recent cohorts that have at least 2 months of visibility
    all_months = sorted(cohort_counts.index)
    selected = all_months[-(max_cohorts + 1):-1] if len(all_months) > max_cohorts else all_months

    latest_period = pos["order_month"].max()
    rows: list[dict[str, Any]] = []
    for cohort in selected:
        cohort_size = int(cohort_counts.loc[cohort, 0])
        if cohort_size == 0:
            continue
        max_observable = (
            (latest_period.year - cohort.year) * 12 + (latest_period.month - cohort.month)
        )
        retention: list[float | None] = []
        for m in range(max_months):
            if m > max_observable:
                retention.append(None)
            else:
                cnt = int(cohort_counts.loc[cohort, m]) if m in cohort_counts.columns else 0
                retention.append(round((cnt / cohort_size) * 100.0, 1))
        rows.append({
            "cohort": str(cohort),
            "size": cohort_size,
            "retention": retention,
        })

    return rows
