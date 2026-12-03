from __future__ import annotations

import json
import re
from datetime import datetime, timezone

import pandas as pd
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import desc, func
from sqlalchemy.orm import Session

from app.core.ingestion import (
    SUPPORTED_EXTENSIONS,
    classify_product_category,
    load_dataframe_from_bytes,
    load_dataframe_from_sql,
    normalize_and_validate,
    preview_dataframe,
)
from app.core.pipeline_service import (
    get_or_create_workspace_config,
    run_training_pipeline,
    save_dataset_transactions,
)
from app.core.security import get_current_user, require_admin
from app.database import get_db
from app.models import DatasetUpload, Transaction, User
from app.schemas import LiveIngestRequest, SqlImportRequest

router = APIRouter(prefix="/api/v1/data", tags=["Data Ingestion"])

MAX_UPLOAD_BYTES = 50 * 1024 * 1024  # 50 MB max file size


@router.get("/datasets")
def list_datasets(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.query(DatasetUpload).order_by(desc(DatasetUpload.id)).limit(20).all()
    return [
        {
            "id": d.id,
            "name": d.name,
            "source_type": d.source_type,
            "row_count": d.row_count,
            "customer_count": d.customer_count,
            "health_score": d.health_score,
            "date_min": d.date_min,
            "date_max": d.date_max,
            "is_active": d.is_active,
            "quality_report": json.loads(d.quality_report_json or "{}"),
            "created_at": d.created_at.isoformat() if d.created_at else None,
        }
        for d in rows
    ]


@router.post("/datasets/{dataset_id}/activate")
def activate_dataset(
    dataset_id: int,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Switch active dataset back to a previously ingested dataset and retrain models on it."""
    target = db.query(DatasetUpload).filter(DatasetUpload.id == dataset_id).first()
    if target is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")

    prev_active = db.query(DatasetUpload).filter(DatasetUpload.is_active.is_(True)).all()
    prev_ids = [d.id for d in prev_active]

    db.query(DatasetUpload).update({"is_active": False})
    target.is_active = True
    db.commit()

    ws = get_or_create_workspace_config(db)
    try:
        run = run_training_pipeline(
            db=db,
            dataset_id=target.id,
            churn_window_days=ws.churn_window_days or 60,
        )
    except Exception as exc:
        db.query(DatasetUpload).update({"is_active": False})
        if prev_ids:
            db.query(DatasetUpload).filter(DatasetUpload.id.in_(prev_ids)).update(
                {"is_active": True}, synchronize_session=False
            )
        db.commit()
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return {
        "dataset_id": target.id,
        "name": target.name,
        "model_run_id": run.id,
        "best_model_name": run.best_model_name,
        "roc_auc": run.roc_auc,
    }


@router.get("/supported-formats")
def get_supported_formats(_user: User = Depends(get_current_user)):
    return {
        "file_extensions": sorted(SUPPORTED_EXTENSIONS),
        "connectors": ["SQL Database (PostgreSQL / MySQL / SQLite)", "Live REST Webhook (/api/v1/data/ingest)"],
    }


@router.post("/preview")
async def preview_uploaded_file(
    file: UploadFile = File(...),
    _admin: User = Depends(require_admin),
):
    """Inspect any CSV/TSV/Excel/JSON/JSONL/Parquet file and auto-suggest column mappings (Admin only)."""
    raw = await file.read()
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Uploaded file exceeds the 50 MB limit.")
    try:
        df, source_type = load_dataframe_from_bytes(file.filename or "upload.csv", raw)
        preview = preview_dataframe(df)
        preview["filename"] = file.filename
        preview["source_type"] = source_type
        return preview
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/upload")
async def upload_dataset_file(
    file: UploadFile = File(...),
    dataset_name: str | None = Form(default=None),
    mapping_json: str | None = Form(default=None),
    auto_train: bool = Form(default=True),
    churn_window_days: int | None = Form(default=None),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Upload, validate, store, and optionally train ML models on CSV/TSV/Excel/JSON/Parquet data."""
    raw = await file.read()
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Uploaded file exceeds the 50 MB limit.")
    try:
        ws = get_or_create_workspace_config(db)
        cat_rules = json.loads(ws.category_rules_json or "[]")
        df, source_type = load_dataframe_from_bytes(file.filename or "upload.csv", raw)
        mapping = json.loads(mapping_json) if mapping_json else None
        clean_df, quality_report = normalize_and_validate(
            df,
            mapping=mapping,
            category_rules=cat_rules,
            category_mode=ws.category_mode or "column_or_rules",
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    upload = save_dataset_transactions(
        db=db,
        clean_df=clean_df,
        quality_report=quality_report,
        name=dataset_name or file.filename or "Uploaded Dataset",
        source_type=source_type,
    )

    model_summary = None
    if auto_train:
        try:
            effective_window = churn_window_days if churn_window_days is not None else int(ws.churn_window_days or 60)
            run = run_training_pipeline(db=db, dataset_id=upload.id, churn_window_days=effective_window)
            model_summary = {
                "model_run_id": run.id,
                "best_model_name": run.best_model_name,
                "roc_auc": run.roc_auc,
                "f1_score": run.f1_score,
            }
        except Exception as exc:
            model_summary = {"error": str(exc)}

    return {
        "dataset_id": upload.id,
        "name": upload.name,
        "source_type": upload.source_type,
        "quality_report": quality_report,
        "model_run": model_summary,
    }


@router.post("/import-sql")
def import_from_sql(
    req: SqlImportRequest,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Import transaction data directly from an external SQL database via read-only SELECT query."""
    try:
        ws = get_or_create_workspace_config(db)
        cat_rules = json.loads(ws.category_rules_json or "[]")
        df = load_dataframe_from_sql(req.connection_url, req.query)
        mapping_dict = req.mapping.model_dump() if req.mapping else None
        clean_df, quality_report = normalize_and_validate(
            df,
            mapping=mapping_dict,
            category_rules=cat_rules,
            category_mode=ws.category_mode or "column_or_rules",
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    upload = save_dataset_transactions(
        db=db,
        clean_df=clean_df,
        quality_report=quality_report,
        name=req.dataset_name,
        source_type="sql",
    )

    model_summary = None
    if req.auto_train:
        try:
            run = run_training_pipeline(db=db, dataset_id=upload.id)
            model_summary = {
                "model_run_id": run.id,
                "best_model_name": run.best_model_name,
                "roc_auc": run.roc_auc,
            }
        except Exception as exc:
            model_summary = {"error": str(exc)}

    return {
        "dataset_id": upload.id,
        "name": upload.name,
        "source_type": "sql",
        "quality_report": quality_report,
        "model_run": model_summary,
    }


@router.post("/ingest")
def live_ingest_transactions(
    req: LiveIngestRequest,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """REST webhook endpoint for live ERP / Shopify / WooCommerce order ingestion."""
    dataset = db.query(DatasetUpload).filter(DatasetUpload.is_active.is_(True)).order_by(desc(DatasetUpload.id)).first()
    if dataset is None:
        raise HTTPException(status_code=404, detail="No active dataset to append live transactions to.")

    if not req.transactions:
        raise HTTPException(status_code=400, detail="Transaction list is empty.")

    ws = get_or_create_workspace_config(db)
    cat_rules = json.loads(ws.category_rules_json or "[]")
    cat_mode = ws.category_mode or "column_or_rules"

    rows_to_add = []
    for idx, item in enumerate(req.transactions):
        dt = pd.to_datetime(item.invoice_date, errors="coerce")
        if pd.isna(dt):
            dt = datetime.now(timezone.utc).replace(tzinfo=None)
        else:
            if getattr(dt, "tzinfo", None) is not None:
                dt = dt.tz_convert(None)
            dt = dt.to_pydatetime()
        amount = item.total_amount if item.total_amount is not None else (item.quantity * item.unit_price)
        inv_id = (item.invoice_id or f"INV-API-{int(dt.timestamp())}-{idx}").strip()
        is_ret = (amount < 0) or (item.quantity < 0) or bool(re.match(r"^C\d+$", inv_id, re.IGNORECASE))
        resolved_cat, _ = classify_product_category(item.product_category, cat_rules, cat_mode)
        rows_to_add.append({
            "dataset_id": dataset.id,
            "customer_id": item.customer_id,
            "customer_name": item.customer_name or f"Customer #{item.customer_id}",
            "customer_email": item.customer_email or "",
            "invoice_id": inv_id,
            "invoice_date": dt,
            "quantity": item.quantity,
            "unit_price": item.unit_price or (amount / item.quantity if item.quantity else amount),
            "total_amount": amount,
            "product_category": resolved_cat,
            "country": item.country,
            "is_return": is_ret,
        })

    db.bulk_insert_mappings(Transaction, rows_to_add)
    db.flush()

    stats = (
        db.query(
            func.count(Transaction.id),
            func.count(func.distinct(Transaction.customer_id)),
            func.min(Transaction.invoice_date),
            func.max(Transaction.invoice_date),
        )
        .filter(Transaction.dataset_id == dataset.id)
        .first()
    )
    if stats:
        dataset.row_count = int(stats[0] or 0)
        dataset.customer_count = int(stats[1] or 0)
        if stats[2]:
            dataset.date_min = stats[2].strftime("%Y-%m-%d")
        if stats[3]:
            dataset.date_max = stats[3].strftime("%Y-%m-%d")
    db.commit()

    retrained_run = None
    if req.retrain:
        run = run_training_pipeline(db=db, dataset_id=dataset.id)
        retrained_run = {"model_run_id": run.id, "roc_auc": run.roc_auc}

    return {
        "ingested_rows": len(rows_to_add),
        "dataset_id": dataset.id,
        "retrained_run": retrained_run,
    }
