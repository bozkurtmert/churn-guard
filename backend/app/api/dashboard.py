from __future__ import annotations

import json
from collections import Counter, defaultdict

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.config import settings
from app.core.features import compute_cohort_heatmap
from app.core.pipeline_service import (
    get_active_model_run,
    get_or_create_workspace_config,
    load_dataset_dataframe,
    serialize_customer_score,
)
from app.core.security import get_current_user
from app.database import get_db
from app.models import CustomerScore, DatasetUpload

router = APIRouter(
    prefix="/api/v1/dashboard",
    tags=["Dashboard"],
    dependencies=[Depends(get_current_user)],
)

_COHORT_CACHE: dict[tuple[int, int, str], list[dict]] = {}


@router.get("/overview")
def get_dashboard_overview(db: Session = Depends(get_db)):
    run = get_active_model_run(db)
    if run is None:
        raise HTTPException(status_code=404, detail="No active model run found.")

    dataset = db.query(DatasetUpload).filter(DatasetUpload.id == run.dataset_id).first()
    score_rows = db.query(CustomerScore).filter(CustomerScore.model_run_id == run.id).all()
    customers = [serialize_customer_score(r) for r in score_rows]

    total_customers = len(customers)
    high_risk = [c for c in customers if c["risk_tier"] == "High"]
    med_risk = [c for c in customers if c["risk_tier"] == "Medium"]
    low_risk = [c for c in customers if c["risk_tier"] == "Low"]

    total_clv = sum(c["predicted_clv"] for c in customers)
    revenue_at_risk = sum(c["predicted_clv"] * c["churn_probability"] for c in customers)
    high_risk_revenue = sum(c["predicted_clv"] * c["churn_probability"] for c in high_risk)
    avg_churn_prob = (sum(c["churn_probability"] for c in customers) / total_customers) if total_customers else 0.0

    # Risk histogram buckets (0-20, 20-40, 40-60, 60-80, 80-100)
    buckets = [
        {"range": "0-20%", "low": 0.0, "high": 0.2, "count": 0, "revenue": 0.0},
        {"range": "20-40%", "low": 0.2, "high": 0.4, "count": 0, "revenue": 0.0},
        {"range": "40-60%", "low": 0.4, "high": 0.6, "count": 0, "revenue": 0.0},
        {"range": "60-80%", "low": 0.6, "high": 0.8, "count": 0, "revenue": 0.0},
        {"range": "80-100%", "low": 0.8, "high": 1.01, "count": 0, "revenue": 0.0},
    ]
    for c in customers:
        p = c["churn_probability"]
        for b in buckets:
            if b["low"] <= p < b["high"]:
                b["count"] += 1
                b["revenue"] = round(b["revenue"] + c["predicted_clv"], 2)
                break

    # RFM Segment breakdown
    seg_stats: dict[str, dict] = defaultdict(lambda: {"count": 0, "revenue_at_risk": 0.0, "prob_sum": 0.0, "clv_sum": 0.0})
    for c in customers:
        s = seg_stats[c["rfm_segment"]]
        s["count"] += 1
        s["revenue_at_risk"] += c["predicted_clv"] * c["churn_probability"]
        s["prob_sum"] += c["churn_probability"]
        s["clv_sum"] += c["predicted_clv"]

    rfm_segments = [
        {
            "segment": seg,
            "count": st["count"],
            "avg_risk": round(st["prob_sum"] / st["count"], 3),
            "total_clv": round(st["clv_sum"], 2),
            "revenue_at_risk": round(st["revenue_at_risk"], 2),
        }
        for seg, st in sorted(seg_stats.items(), key=lambda x: x[1]["revenue_at_risk"], reverse=True)
    ]

    # 2x2 CLV x Risk Priority Matrix counts & stratified scatter points across all 4 quadrants
    ws = get_or_create_workspace_config(db)
    high_risk_threshold = float(ws.high_risk_threshold or settings.high_risk_threshold)
    vip_clv_q = min(0.95, max(0.30, float(ws.vip_clv_percentile or 0.60)))
    if customers:
        clvs = sorted(c["predicted_clv"] for c in customers)
        q_idx = min(len(clvs) - 1, max(0, int(round((len(clvs) - 1) * vip_clv_q))))
        clv_cutoff = float(clvs[q_idx])
    else:
        clv_cutoff = 0.0

    quad_counts = Counter(c["priority_quadrant"] for c in customers)
    quad_revenue: dict[str, float] = defaultdict(float)
    by_quad: dict[str, list[dict]] = defaultdict(list)
    for c in customers:
        quad_revenue[c["priority_quadrant"]] += c["predicted_clv"] * c["churn_probability"]
        by_quad[c["priority_quadrant"]].append(c)

    scatter_sample: list[dict] = []
    for q in ("vip_rescue", "automated_winback", "loyalty_reward", "low_priority"):
        pts = sorted(
            by_quad.get(q, []),
            key=lambda c: c["predicted_clv"] * max(c["churn_probability"], 0.1),
            reverse=True,
        )[:45]
        scatter_sample.extend(pts)

    matrix_points = [
        {
            "customer_id": c["customer_id"],
            "customer_name": c["customer_name"],
            "churn_probability": round(c["churn_probability"] * 100, 1),
            "predicted_clv": round(c["predicted_clv"], 0),
            "priority_quadrant": c["priority_quadrant"],
            "rfm_segment": c["rfm_segment"],
        }
        for c in scatter_sample
    ]

    # Category risk breakdown
    cat_stats: dict[str, dict] = defaultdict(lambda: {"count": 0, "prob_sum": 0.0, "at_risk_rev": 0.0})
    for c in customers:
        st = cat_stats[c["favorite_category"]]
        st["count"] += 1
        st["prob_sum"] += c["churn_probability"]
        st["at_risk_rev"] += c["predicted_clv"] * c["churn_probability"]
    category_risk = [
        {
            "category": cat,
            "customers": st["count"],
            "avg_risk_pct": round((st["prob_sum"] / st["count"]) * 100, 1),
            "revenue_at_risk": round(st["at_risk_rev"], 2),
        }
        for cat, st in sorted(cat_stats.items(), key=lambda x: x[1]["at_risk_rev"], reverse=True)[:8]
    ]

    # Cohort retention heatmap (cached per dataset snapshot)
    cohorts: list[dict] = []
    if dataset is not None:
        cache_key = (dataset.id, int(dataset.row_count or 0), str(dataset.date_max or ""))
        if cache_key in _COHORT_CACHE:
            cohorts = _COHORT_CACHE[cache_key]
        else:
            tx_df = load_dataset_dataframe(db, run.dataset_id)
            cohorts = compute_cohort_heatmap(tx_df, max_cohorts=8, max_months=7) if not tx_df.empty else []
            if len(_COHORT_CACHE) >= 4:
                _COHORT_CACHE.clear()
            _COHORT_CACHE[cache_key] = cohorts
    else:
        tx_df = load_dataset_dataframe(db, run.dataset_id)
        cohorts = compute_cohort_heatmap(tx_df, max_cohorts=8, max_months=7) if not tx_df.empty else []

    drift_report = json.loads(run.drift_report_json or "{}")
    quality_report = json.loads(dataset.quality_report_json or "{}") if dataset else {}

    return {
        "kpis": {
            "total_customers": total_customers,
            "high_risk_count": len(high_risk),
            "medium_risk_count": len(med_risk),
            "low_risk_count": len(low_risk),
            "vip_rescue_count": quad_counts.get("vip_rescue", 0),
            "avg_churn_risk": round(avg_churn_prob, 4),
            "total_predicted_clv": round(total_clv, 2),
            "revenue_at_risk": round(revenue_at_risk, 2),
            "high_risk_revenue": round(high_risk_revenue, 2),
            "model_roc_auc": run.roc_auc,
            "model_name": run.best_model_name,
            "data_health_score": dataset.health_score if dataset else 100.0,
            "drift_status": drift_report.get("overall_status", "stable"),
        },
        "active_dataset": {
            "id": dataset.id,
            "name": dataset.name,
            "source_type": dataset.source_type,
            "row_count": dataset.row_count,
            "customer_count": dataset.customer_count,
            "date_min": dataset.date_min,
            "date_max": dataset.date_max,
            "health_score": dataset.health_score,
            "quality_report": quality_report,
        } if dataset else None,
        "risk_distribution": [
            {"range": b["range"], "count": b["count"], "revenue": b["revenue"]} for b in buckets
        ],
        "rfm_segments": rfm_segments,
        "priority_matrix": {
            "high_risk_threshold_pct": round(high_risk_threshold * 100, 1),
            "clv_cutoff": round(clv_cutoff, 2),
            "summary": [
                {
                    "quadrant": q,
                    "count": quad_counts.get(q, 0),
                    "revenue_at_risk": round(quad_revenue.get(q, 0.0), 2),
                }
                for q in ("vip_rescue", "automated_winback", "loyalty_reward", "low_priority")
            ],
            "points": matrix_points,
        },
        "category_risk": category_risk,
        "cohort_retention": cohorts,
    }
