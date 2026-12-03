from __future__ import annotations

import json
import re
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.config import settings
from app.core.email_service import render_executive_email_html, send_smtp_email, test_smtp_connection
from app.core.pipeline_service import (
    get_active_model_run,
    get_or_create_smtp_config,
    get_or_create_workspace_config,
    serialize_customer_score,
)
from app.core.security import decrypt_secret, encrypt_secret, get_current_user, require_admin
from app.database import get_db
from app.models import CustomerScore, EmailLog, User
from app.schemas import SendReportRequest, SmtpConfigUpdate, SmtpTestRequest

router = APIRouter(prefix="/api/v1/reports", tags=["Corporate Email Reports"])

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _build_report_payload(
    db: Session,
    top_n: int = 8,
    report_type: str = "executive_summary",
    high_risk_threshold: float = 0.65,
):
    run = get_active_model_run(db)
    if run is None:
        raise HTTPException(status_code=404, detail="No active scored dataset available.")

    rows = db.query(CustomerScore).filter(CustomerScore.model_run_id == run.id).all()
    customers = [serialize_customer_score(r) for r in rows]

    high_risk = [c for c in customers if c["risk_tier"] == "High"]
    vip_rescue = [c for c in customers if c["priority_quadrant"] == "vip_rescue"]
    at_risk_rev = sum(c["predicted_clv"] * c["churn_probability"] for c in customers)
    avg_risk = (sum(c["churn_probability"] for c in customers) / len(customers)) if customers else 0.0

    if report_type == "high_risk_alert":
        above_threshold = [c for c in customers if c["churn_probability"] >= high_risk_threshold]
        pool = above_threshold if above_threshold else customers
        priority_sorted = sorted(
            pool,
            key=lambda c: (
                1 if c["priority_quadrant"] == "vip_rescue" else 0,
                c["predicted_clv"] * c["churn_probability"],
            ),
            reverse=True,
        )
    else:
        priority_sorted = sorted(
            customers,
            key=lambda c: (1 if c["priority_quadrant"] == "vip_rescue" else 0, c["predicted_clv"] * c["churn_probability"]),
            reverse=True,
        )

    summary = {
        "total_customers": len(customers),
        "high_risk_count": len(high_risk),
        "vip_rescue_count": len(vip_rescue),
        "at_risk_revenue": round(at_risk_rev, 2),
        "avg_churn_risk": round(avg_risk, 4),
        "model_name": run.best_model_name,
        "roc_auc": run.roc_auc,
    }
    return summary, priority_sorted[:top_n]


@router.get("/smtp-config")
def get_smtp_config(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cfg = get_or_create_smtp_config(db)
    is_admin = current_user.role == "admin"
    return {
        "smtp_host": cfg.smtp_host if is_admin else "Managed by Organization Admin",
        "smtp_port": cfg.smtp_port if is_admin else 587,
        "username": cfg.username if is_admin else "",
        "has_password": bool(cfg.password),
        "use_tls": cfg.use_tls,
        "from_email": cfg.from_email,
        "from_name": cfg.from_name,
        "recipients": json.loads(cfg.recipients_json or "[]"),
        "team_groups": json.loads(cfg.team_groups_json or "[]"),
        "apply_to_all_employees": bool(cfg.apply_to_all_employees),
        "locked_by_admin": bool(cfg.locked_by_admin),
        "schedule_frequency": cfg.schedule_frequency,
        "alert_threshold": cfg.alert_threshold,
        "is_configured": cfg.is_configured,
        "can_edit_smtp": is_admin,
    }


@router.put("/smtp-config")
def update_smtp_config(
    req: SmtpConfigUpdate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cfg = get_or_create_smtp_config(db)
    cfg.smtp_host = req.smtp_host.strip()
    cfg.smtp_port = req.smtp_port
    cfg.username = req.username.strip()
    if req.password is not None and req.password != "":
        cfg.password = encrypt_secret(req.password)
    cfg.use_tls = req.use_tls
    cfg.from_email = req.from_email.strip()
    cfg.from_name = req.from_name.strip()
    clean_recipients = [r.strip() for r in req.recipients if r and EMAIL_REGEX.match(r.strip())]
    cfg.recipients_json = json.dumps(clean_recipients)
    if req.team_groups is not None:
        cleaned_groups = [
            {
                "name": g.name.strip(),
                "emails": [e.strip() for e in g.emails if e and EMAIL_REGEX.match(e.strip())],
            }
            for g in req.team_groups
            if g.name.strip()
        ]
        cfg.team_groups_json = json.dumps(cleaned_groups)
    cfg.apply_to_all_employees = req.apply_to_all_employees
    cfg.locked_by_admin = req.locked_by_admin
    cfg.schedule_frequency = req.schedule_frequency
    cfg.alert_threshold = req.alert_threshold
    cfg.is_configured = bool(cfg.smtp_host and cfg.username and cfg.password)
    cfg.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(cfg)
    return {
        "saved": True,
        "is_configured": cfg.is_configured,
        "apply_to_all_employees": cfg.apply_to_all_employees,
        "locked_by_admin": cfg.locked_by_admin,
        "recipients_count": len(clean_recipients),
    }


@router.post("/smtp-test")
def test_smtp_settings(
    req: SmtpTestRequest | None = None,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cfg = get_or_create_smtp_config(db)
    host = (req.smtp_host if req and req.smtp_host is not None else cfg.smtp_host).strip()
    port = req.smtp_port if req and req.smtp_port is not None else cfg.smtp_port
    username = (req.username if req and req.username is not None else cfg.username).strip()
    password = req.password if req and req.password else decrypt_secret(cfg.password)
    use_tls = req.use_tls if req and req.use_tls is not None else cfg.use_tls
    return test_smtp_connection(
        smtp_host=host,
        smtp_port=port,
        username=username,
        password=password,
        use_tls=use_tls,
    )


@router.get("/preview")
def preview_email_report(
    language: str = Query(default="en", pattern="^(en|tr|de|ru|ar|zh|ja|es|fr|it)$"),
    report_type: str = Query(default="executive_summary", pattern="^(executive_summary|high_risk_alert)$"),
    include_top_n: int = Query(default=8, ge=3, le=20),
    custom_note: str | None = None,
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ws = get_or_create_workspace_config(db)
    threshold = float(ws.high_risk_threshold or settings.high_risk_threshold)
    summary, top_customers = _build_report_payload(
        db,
        top_n=include_top_n,
        report_type=report_type,
        high_risk_threshold=threshold,
    )
    subject, html = render_executive_email_html(
        summary=summary,
        top_customers=top_customers,
        language=language,
        report_type=report_type,
        custom_note=custom_note,
        currency=ws.currency or "USD",
        company_name=ws.company_name or "ChurnGuard",
        high_risk_threshold=threshold,
    )
    return {
        "subject": subject,
        "html": html,
        "summary": summary,
        "currency": ws.currency or "USD",
    }


@router.post("/send")
def send_email_report(
    req: SendReportRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cfg = get_or_create_smtp_config(db)
    ws = get_or_create_workspace_config(db)
    if not req.dry_run and not cfg.apply_to_all_employees and current_user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Live report dispatching via organization SMTP is restricted to Administrators.",
        )

    raw_recipients = req.recipients if req.recipients else json.loads(cfg.recipients_json or "[]")
    recipients = [r.strip() for r in raw_recipients if r and EMAIL_REGEX.match(r.strip())]
    if not recipients:
        raise HTTPException(status_code=400, detail="Please add at least one valid recipient email address.")

    threshold = float(ws.high_risk_threshold or settings.high_risk_threshold)
    summary, top_customers = _build_report_payload(
        db,
        top_n=req.include_top_n,
        report_type=req.report_type,
        high_risk_threshold=threshold,
    )
    subject, html = render_executive_email_html(
        summary=summary,
        top_customers=top_customers,
        language=req.language,
        report_type=req.report_type,
        custom_note=req.custom_note,
        currency=ws.currency or "USD",
        company_name=ws.company_name or "ChurnGuard",
        high_risk_threshold=threshold,
    )

    result = send_smtp_email(
        smtp_host=cfg.smtp_host,
        smtp_port=cfg.smtp_port,
        username=cfg.username,
        password=decrypt_secret(cfg.password),
        use_tls=cfg.use_tls,
        from_email=cfg.from_email,
        from_name=cfg.from_name,
        recipients=recipients,
        subject=subject,
        html_body=html,
        dry_run=req.dry_run,
    )

    log = EmailLog(
        subject=subject,
        recipients_json=json.dumps(recipients),
        report_type=req.report_type,
        status=result["status"],
        error_message=result["message"] if result["status"] != "sent" else None,
        summary_json=json.dumps(summary),
    )
    db.add(log)
    db.commit()
    db.refresh(log)

    return {
        "log_id": log.id,
        "status": result["status"],
        "code": result.get("code"),
        "message": result["message"],
        "subject": subject,
        "recipients": recipients,
    }


@router.get("/logs")
def list_email_logs(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.query(EmailLog).order_by(desc(EmailLog.id)).limit(25).all()
    return [
        {
            "id": r.id,
            "subject": r.subject,
            "recipients": json.loads(r.recipients_json or "[]"),
            "report_type": r.report_type,
            "status": r.status,
            "error_message": r.error_message,
            "summary": json.loads(r.summary_json or "{}"),
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]
