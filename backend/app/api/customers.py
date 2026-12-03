from __future__ import annotations

import io
import json
from collections import OrderedDict
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
import pandas as pd
from sqlalchemy import asc, desc, or_
from sqlalchemy.orm import Session

from app.core.pipeline_service import (
    get_active_model_run,
    get_or_create_workspace_config,
    serialize_customer_score,
)
from app.core.retention import generate_personalized_offer
from app.core.security import get_current_user
from app.database import get_db
from app.models import CustomerScore, Transaction
from app.schemas import LANG_PATTERN, OfferGenerateRequest

router = APIRouter(
    prefix="/api/v1/customers",
    tags=["Customers"],
    dependencies=[Depends(get_current_user)],
)


def _sanitize_spreadsheet_cell(val: Any) -> Any:
    """Prevent CSV/Excel formula injection (=, +, -, @, tab, CR) on string cells."""
    if isinstance(val, str):
        stripped = val.lstrip()
        if stripped and stripped[0] in ("=", "+", "-", "@", "\t", "\r"):
            return "'" + val
    return val


def _apply_customer_filters(
    query,
    search,
    risk_tier,
    quadrant,
    segment,
    min_prob: float | None = None,
    max_prob: float | None = None,
):
    if search:
        like = f"%{search.strip()}%"
        query = query.filter(
            or_(
                CustomerScore.customer_id.ilike(like),
                CustomerScore.customer_name.ilike(like),
                CustomerScore.customer_email.ilike(like),
                CustomerScore.favorite_category.ilike(like),
                CustomerScore.country.ilike(like),
            )
        )
    if risk_tier and risk_tier != "all":
        query = query.filter(CustomerScore.risk_tier == risk_tier)
    if quadrant and quadrant != "all":
        query = query.filter(CustomerScore.priority_quadrant == quadrant)
    if segment and segment != "all":
        query = query.filter(CustomerScore.rfm_segment == segment)
    if min_prob is not None:
        query = query.filter(CustomerScore.churn_probability >= min_prob)
    if max_prob is not None:
        if max_prob >= 0.999:
            query = query.filter(CustomerScore.churn_probability <= 1.0)
        else:
            query = query.filter(CustomerScore.churn_probability < max_prob)
    return query


@router.get("")
def list_customers(
    search: str | None = None,
    risk_tier: str | None = None,
    quadrant: str | None = None,
    segment: str | None = None,
    min_prob: float | None = Query(default=None, ge=0.0, le=1.0),
    max_prob: float | None = Query(default=None, ge=0.0, le=1.0),
    sort_by: str = Query(default="churn_probability"),
    sort_dir: str = Query(default="desc", pattern="^(asc|desc)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=5, le=100),
    db: Session = Depends(get_db),
):
    run = get_active_model_run(db)
    if run is None:
        return {"items": [], "total": 0, "page": page, "page_size": page_size}

    q = db.query(CustomerScore).filter(CustomerScore.model_run_id == run.id)
    q = _apply_customer_filters(q, search, risk_tier, quadrant, segment, min_prob=min_prob, max_prob=max_prob)

    total = q.count()
    sort_map = {
        "churn_probability": CustomerScore.churn_probability,
        "predicted_clv": CustomerScore.predicted_clv,
        "monetary_total": CustomerScore.monetary_total,
        "recency_days": CustomerScore.recency_days,
        "frequency": CustomerScore.frequency,
    }
    sort_col = sort_map.get(sort_by, CustomerScore.churn_probability)
    order_clause = desc(sort_col) if sort_dir == "desc" else asc(sort_col)

    rows = q.order_by(order_clause).offset((page - 1) * page_size).limit(page_size).all()
    return {
        "items": [serialize_customer_score(r) for r in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/export")
def export_customers(
    format: str = Query(default="xlsx", pattern="^(csv|xlsx)$"),
    search: str | None = None,
    risk_tier: str | None = None,
    quadrant: str | None = None,
    segment: str | None = None,
    min_prob: float | None = Query(default=None, ge=0.0, le=1.0),
    max_prob: float | None = Query(default=None, ge=0.0, le=1.0),
    lang: str | None = Query(default=None, pattern=LANG_PATTERN),
    db: Session = Depends(get_db),
):
    """Export filtered customer action list to Excel (.xlsx) or CSV for CRM / Ads upload."""
    run = get_active_model_run(db)
    if run is None:
        raise HTTPException(status_code=404, detail="No active scored customers.")

    q = db.query(CustomerScore).filter(CustomerScore.model_run_id == run.id)
    q = _apply_customer_filters(q, search, risk_tier, quadrant, segment, min_prob=min_prob, max_prob=max_prob)
    rows = q.order_by(desc(CustomerScore.churn_probability)).all()

    ws = get_or_create_workspace_config(db)
    seg_labels = json.loads(ws.segment_labels_json or "{}")
    quad_labels = json.loads(ws.quadrant_labels_json or "{}")
    currency = ws.currency or "USD"
    effective_lang = lang or ws.default_language or "en"
    is_tr = effective_lang == "tr"

    columns = (
        [
            "Müşteri No",
            "Müşteri Adı",
            "E-posta",
            "Ülke",
            "Favori Kategori",
            "Kayıp Olasılığı (%)",
            "Risk Seviyesi",
            "Strateji Önceliği",
            "Müşteri Segmenti",
            f"Tahmini 12 Aylık Değer ({currency})",
            f"Geçmiş Net Harcama ({currency})",
            "Sipariş Sayısı",
            "Son Sipariş (Gün)",
            "İade Oranı (%)",
            "Ana Risk Nedeni",
            "Önerilen Aksiyon",
            "Önerilen İndirim (%)",
        ]
        if is_tr
        else [
            "Customer ID",
            "Customer Name",
            "Email",
            "Country",
            "Favorite Category",
            "Churn Probability (%)",
            "Risk Tier",
            "Priority Quadrant",
            "RFM Segment",
            f"Predicted 12M CLV ({currency})",
            f"Historical Spend ({currency})",
            "Orders",
            "Recency (Days)",
            "Return Rate (%)",
            "Primary Risk Driver",
            "Recommended Action",
            "Suggested Discount (%)",
        ]
    )

    risk_tier_tr = {"High": "Yüksek", "Medium": "Orta", "Low": "Düşük"}

    records = []
    for r in rows:
        item = serialize_customer_score(r)
        top_driver = (
            item["risk_drivers"][0].get("reason_tr" if is_tr else "reason_en", "")
            if item["risk_drivers"]
            else ""
        )
        action = item["recommended_action"]
        action_title = action.get("title_tr" if is_tr else "title_en", "") or action.get("title_en", "")
        tier_val = risk_tier_tr.get(item["risk_tier"], item["risk_tier"]) if is_tr else item["risk_tier"]
        quad_val = quad_labels.get(item["priority_quadrant"], item["priority_quadrant"])
        seg_val = seg_labels.get(item["rfm_segment"], item["rfm_segment"])
        values = [
            _sanitize_spreadsheet_cell(item["customer_id"]),
            _sanitize_spreadsheet_cell(item["customer_name"]),
            _sanitize_spreadsheet_cell(item["customer_email"]),
            _sanitize_spreadsheet_cell(item["country"]),
            _sanitize_spreadsheet_cell(item["favorite_category"]),
            round(item["churn_probability"] * 100, 1),
            tier_val,
            _sanitize_spreadsheet_cell(quad_val),
            _sanitize_spreadsheet_cell(seg_val),
            item["predicted_clv"],
            item["monetary_total"],
            item["frequency"],
            item["recency_days"],
            round(item["return_rate"] * 100, 1),
            _sanitize_spreadsheet_cell(top_driver),
            _sanitize_spreadsheet_cell(action_title),
            action.get("suggested_discount_pct", 0),
        ]
        records.append(dict(zip(columns, values)))

    df = pd.DataFrame(records, columns=columns)
    buf = io.BytesIO()
    if format == "xlsx":
        with pd.ExcelWriter(buf, engine="openpyxl") as writer:
            df.to_excel(writer, index=False, sheet_name="ChurnGuard Action List")
        buf.seek(0)
        return StreamingResponse(
            buf,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": 'attachment; filename="churnguard_action_list.xlsx"'},
        )
    else:
        csv_bytes = df.to_csv(index=False).encode("utf-8-sig")
        return StreamingResponse(
            io.BytesIO(csv_bytes),
            media_type="text/csv",
            headers={"Content-Disposition": 'attachment; filename="churnguard_action_list.csv"'},
        )


@router.get("/{customer_id}")
def get_customer_detail(customer_id: str, db: Session = Depends(get_db)):
    run = get_active_model_run(db)
    if run is None:
        raise HTTPException(status_code=404, detail="No active model run.")

    row = (
        db.query(CustomerScore)
        .filter(CustomerScore.model_run_id == run.id, CustomerScore.customer_id == customer_id)
        .first()
    )
    if row is None:
        raise HTTPException(status_code=404, detail=f"Customer '{customer_id}' not found.")

    all_txs = (
        db.query(Transaction)
        .filter(Transaction.dataset_id == run.dataset_id, Transaction.customer_id == customer_id)
        .order_by(desc(Transaction.invoice_date), desc(Transaction.id))
        .all()
    )

    grouped_orders: OrderedDict[str, dict[str, Any]] = OrderedDict()
    for t in all_txs:
        inv_key = str(t.invoice_id)
        if inv_key not in grouped_orders:
            grouped_orders[inv_key] = {
                "invoice_id": inv_key,
                "invoice_date": t.invoice_date,
                "categories": [],
                "quantity": 0.0,
                "total_amount": 0.0,
                "line_item_count": 0,
                "return_lines": 0,
            }
        grp = grouped_orders[inv_key]
        if t.invoice_date > grp["invoice_date"]:
            grp["invoice_date"] = t.invoice_date
        if t.product_category and t.product_category not in grp["categories"]:
            grp["categories"].append(t.product_category)
        grp["quantity"] += float(t.quantity or 0.0)
        grp["total_amount"] += float(t.total_amount or 0.0)
        grp["line_item_count"] += 1
        if t.is_return:
            grp["return_lines"] += 1

    sorted_orders = sorted(grouped_orders.values(), key=lambda g: g["invoice_date"], reverse=True)[:20]

    detail = serialize_customer_score(row)
    detail["recent_transactions"] = [
        {
            "invoice_id": g["invoice_id"],
            "invoice_date": g["invoice_date"].strftime("%Y-%m-%d"),
            "product_category": ", ".join(g["categories"]) if g["categories"] else "Uncategorized",
            "quantity": round(g["quantity"], 2),
            "total_amount": round(g["total_amount"], 2),
            "line_item_count": g["line_item_count"],
            "is_return": (g["return_lines"] == g["line_item_count"]) or (g["total_amount"] < 0),
        }
        for g in sorted_orders
    ]
    return detail


@router.post("/{customer_id}/offer")
def generate_offer_for_customer(
    customer_id: str,
    req: OfferGenerateRequest,
    db: Session = Depends(get_db),
):
    run = get_active_model_run(db)
    if run is None:
        raise HTTPException(status_code=404, detail="No active model run.")

    row = (
        db.query(CustomerScore)
        .filter(CustomerScore.model_run_id == run.id, CustomerScore.customer_id == customer_id)
        .first()
    )
    if row is None:
        raise HTTPException(status_code=404, detail=f"Customer '{customer_id}' not found.")

    ws = get_or_create_workspace_config(db)
    customer = serialize_customer_score(row)
    offer = generate_personalized_offer(
        customer=customer,
        language=req.language,
        max_discount_pct=req.max_discount_pct,
        use_llm=req.use_llm,
        tone=req.tone,
        currency=ws.currency or "USD",
    )
    return offer
