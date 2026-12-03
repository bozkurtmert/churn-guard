from __future__ import annotations

import json

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.config import settings
from app.core.ml_engine import predict_single_customer
from app.core.pipeline_service import (
    get_active_bundle,
    get_active_model_run,
    get_or_create_workspace_config,
    run_training_pipeline,
)
from app.core.security import get_current_user, require_admin
from app.database import get_db
from app.models import ModelRun, User
from app.schemas import SinglePredictRequest, TrainRequest

router = APIRouter(prefix="/api/v1/ml", tags=["MLOps & Scoring"])


def _serialize_run(run: ModelRun) -> dict:
    return {
        "id": run.id,
        "dataset_id": run.dataset_id,
        "best_model_name": run.best_model_name,
        "churn_window_days": run.churn_window_days,
        "roc_auc": run.roc_auc,
        "pr_auc": run.pr_auc,
        "f1_score": run.f1_score,
        "precision": run.precision_score,
        "recall": run.recall_score,
        "brier_score": run.brier_score,
        "train_size": run.train_size,
        "test_size": run.test_size,
        "churn_rate": run.churn_rate,
        "model_comparison": json.loads(run.model_comparison_json or "[]"),
        "feature_importance": json.loads(run.feature_importance_json or "[]"),
        "drift_report": json.loads(run.drift_report_json or "{}"),
        "is_active": run.is_active,
        "created_at": run.created_at.isoformat() if run.created_at else None,
    }


@router.get("/runs")
def list_model_runs(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.query(ModelRun).order_by(desc(ModelRun.id)).limit(20).all()
    return [_serialize_run(r) for r in rows]


@router.get("/active")
def get_active_model_details(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    run = get_active_model_run(db)
    if run is None:
        raise HTTPException(status_code=404, detail="No active model run found.")
    return _serialize_run(run)


@router.post("/train")
def trigger_retraining(
    req: TrainRequest,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    try:
        run = run_training_pipeline(
            db=db,
            dataset_id=req.dataset_id,
            churn_window_days=req.churn_window_days,
        )
        return _serialize_run(run)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/predict")
def predict_single(
    req: SinglePredictRequest,
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Real-time single customer churn scoring API for external ERP / CRM integrations."""
    try:
        _, bundle = get_active_bundle(db)
        ws = get_or_create_workspace_config(db)
        threshold = float(ws.high_risk_threshold or settings.high_risk_threshold)
        return predict_single_customer(
            bundle,
            req.model_dump(),
            high_risk_threshold=threshold,
            currency=ws.currency or "USD",
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
