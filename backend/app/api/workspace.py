from __future__ import annotations

import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.config import settings
from app.core.ingestion import find_all_category_matches
from app.core.pipeline_service import (
    DEFAULT_QUADRANT_LABELS_EN,
    DEFAULT_QUADRANT_LABELS_TR,
    DEFAULT_SEGMENT_LABELS_EN,
    DEFAULT_SEGMENT_LABELS_TR,
    QUADRANT_LABEL_PRESETS,
    SEGMENT_LABEL_PRESETS,
    get_or_create_workspace_config,
    rescore_active_model_run,
    run_training_pipeline,
)
from app.core.security import get_current_user, require_admin
from app.database import get_db
from app.models import User
from app.schemas import CategoryTestRequest, DemoModeUpdate, WorkspaceConfigUpdate

router = APIRouter(prefix="/api/v1/workspace", tags=["Workspace Settings"])


def _serialize_workspace(cfg) -> dict:
    seg_labels = json.loads(cfg.segment_labels_json or "{}")
    quad_labels = json.loads(cfg.quadrant_labels_json or "{}")
    cat_rules = json.loads(cfg.category_rules_json or "[]")
    return {
        "company_name": cfg.company_name,
        "default_language": cfg.default_language,
        "currency": cfg.currency,
        "setup_completed": cfg.setup_completed,
        "churn_window_days": cfg.churn_window_days or 60,
        "high_risk_threshold": cfg.high_risk_threshold or 0.65,
        "vip_clv_percentile": cfg.vip_clv_percentile or 0.60,
        "category_mode": cfg.category_mode or "column_or_rules",
        "category_rules": cat_rules,
        "demo_mode_enabled": bool(settings.demo_mode and cfg.demo_mode_enabled),
        "demo_banner_dismissed": bool(cfg.demo_banner_dismissed),
        "segment_labels": {**DEFAULT_SEGMENT_LABELS_EN, **seg_labels},
        "quadrant_labels": {**DEFAULT_QUADRANT_LABELS_EN, **quad_labels},
        "presets": {
            "en": {
                "segment_labels": DEFAULT_SEGMENT_LABELS_EN,
                "quadrant_labels": DEFAULT_QUADRANT_LABELS_EN,
            },
            "tr": {
                "segment_labels": DEFAULT_SEGMENT_LABELS_TR,
                "quadrant_labels": DEFAULT_QUADRANT_LABELS_TR,
            },
        },
        "updated_at": cfg.updated_at.isoformat() if cfg.updated_at else None,
    }


@router.get("/settings")
def get_workspace_settings(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cfg = get_or_create_workspace_config(db)
    return _serialize_workspace(cfg)


@router.put("/settings")
def update_workspace_settings(
    req: WorkspaceConfigUpdate,
    retrain_if_rules_changed: bool = Query(default=False),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cfg = get_or_create_workspace_config(db)
    window_changed = cfg.churn_window_days != req.churn_window_days
    currency_changed = (cfg.currency or "USD") != req.currency
    thresholds_changed = (
        abs((cfg.high_risk_threshold or 0.65) - req.high_risk_threshold) > 1e-4
        or abs((cfg.vip_clv_percentile or 0.60) - req.vip_clv_percentile) > 1e-4
    )

    cfg.company_name = req.company_name.strip() or "ChurnGuard Workspace"
    cfg.default_language = req.default_language
    cfg.currency = req.currency
    cfg.setup_completed = req.setup_completed
    cfg.churn_window_days = req.churn_window_days
    cfg.high_risk_threshold = req.high_risk_threshold
    cfg.vip_clv_percentile = req.vip_clv_percentile
    cfg.category_mode = req.category_mode

    if req.category_rules is not None:
        cleaned_rules = [
            {
                "name": r.name.strip(),
                "keywords": [kw.strip() for kw in r.keywords if kw.strip()],
            }
            for r in req.category_rules
            if r.name.strip()
        ]
        cfg.category_rules_json = json.dumps(cleaned_rules)

    if req.segment_labels is not None:
        cleaned_seg = {
            k: (v.strip() or DEFAULT_SEGMENT_LABELS_EN.get(k, k))
            for k, v in req.segment_labels.items()
            if k in DEFAULT_SEGMENT_LABELS_EN
        }
        cfg.segment_labels_json = json.dumps({**DEFAULT_SEGMENT_LABELS_EN, **cleaned_seg})

    if req.quadrant_labels is not None:
        cleaned_quad = {
            k: (v.strip() or DEFAULT_QUADRANT_LABELS_EN.get(k, k))
            for k, v in req.quadrant_labels.items()
            if k in DEFAULT_QUADRANT_LABELS_EN
        }
        cfg.quadrant_labels_json = json.dumps({**DEFAULT_QUADRANT_LABELS_EN, **cleaned_quad})

    cfg.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(cfg)

    retrained = False
    retrain_error: str | None = None
    if retrain_if_rules_changed:
        if window_changed:
            try:
                run_training_pipeline(db=db, churn_window_days=cfg.churn_window_days)
                retrained = True
            except Exception as exc:
                retrain_error = str(exc)
        elif thresholds_changed or currency_changed:
            try:
                rescore_active_model_run(db=db)
                retrained = True
            except Exception as exc:
                retrain_error = str(exc)

    out = _serialize_workspace(cfg)
    out["retrained"] = retrained
    if retrain_error:
        out["retrain_error"] = retrain_error
    return out


@router.patch("/demo-mode")
def update_demo_mode(
    req: DemoModeUpdate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin-only control to disable/enable Demo Login Mode or dismiss the top warning banner."""
    cfg = get_or_create_workspace_config(db)
    if req.demo_mode_enabled is not None:
        cfg.demo_mode_enabled = req.demo_mode_enabled
    if req.demo_banner_dismissed is not None:
        cfg.demo_banner_dismissed = req.demo_banner_dismissed
    cfg.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(cfg)
    return _serialize_workspace(cfg)


@router.post("/reset-labels")
def reset_workspace_labels(
    preset: str = Query(default="en", pattern="^(en|tr|de|ru|ar|zh|ja|es|fr|it)$"),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cfg = get_or_create_workspace_config(db)
    seg_preset = SEGMENT_LABEL_PRESETS.get(preset, DEFAULT_SEGMENT_LABELS_EN)
    quad_preset = QUADRANT_LABEL_PRESETS.get(preset, DEFAULT_QUADRANT_LABELS_EN)
    cfg.segment_labels_json = json.dumps(seg_preset)
    cfg.quadrant_labels_json = json.dumps(quad_preset)
    cfg.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(cfg)
    return _serialize_workspace(cfg)


@router.post("/test-category")
def test_category_classification(
    req: CategoryTestRequest,
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Live rule tester with multi-category conflict detection:
    - 0 matches -> status='unmatched'
    - 1 match   -> status='matched'
    - 2+ matches -> status='ambiguous' (prevents blindly picking the first category)
    """
    cfg = get_or_create_workspace_config(db)
    rules = (
        [r.model_dump() for r in req.rules]
        if req.rules is not None
        else json.loads(cfg.category_rules_json or "[]")
    )
    mode = req.category_mode or cfg.category_mode or "column_or_rules"
    matches = find_all_category_matches(req.product_text, rules=rules)

    if len(matches) == 0:
        return {
            "input": req.product_text,
            "status": "unmatched",
            "detected_category": None,
            "matched_by_rule": False,
            "matched_keyword": None,
            "matches": [],
            "category_mode": mode,
        }
    if len(matches) == 1:
        only = matches[0]
        return {
            "input": req.product_text,
            "status": "matched",
            "detected_category": only["category"],
            "matched_by_rule": True,
            "matched_keyword": only["matched_keywords"][0],
            "matches": matches,
            "category_mode": mode,
        }
    return {
        "input": req.product_text,
        "status": "ambiguous",
        "detected_category": None,
        "matched_by_rule": False,
        "matched_keyword": None,
        "matches": matches,
        "category_mode": mode,
    }
