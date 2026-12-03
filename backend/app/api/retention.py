from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.core.pipeline_service import get_active_model_run, serialize_customer_score
from app.core.retention import simulate_retention_roi
from app.core.security import get_current_user
from app.database import get_db
from app.models import Campaign, CustomerScore
from app.schemas import CampaignCreateRequest, CampaignStatusUpdate, SimulatorRequest

router = APIRouter(
    prefix="/api/v1/retention",
    tags=["Retention & ROI"],
    dependencies=[Depends(get_current_user)],
)


def _load_active_customers(db: Session) -> list[dict]:
    run = get_active_model_run(db)
    if run is None:
        return []
    rows = db.query(CustomerScore).filter(CustomerScore.model_run_id == run.id).all()
    return [serialize_customer_score(r) for r in rows]


@router.post("/simulate")
def simulate_roi(req: SimulatorRequest, db: Session = Depends(get_db)):
    customers = _load_active_customers(db)
    return simulate_retention_roi(
        customers=customers,
        risk_threshold=req.risk_threshold,
        discount_pct=req.discount_pct,
        expected_save_rate=req.expected_save_rate,
        campaign_fixed_cost=req.campaign_fixed_cost,
        min_clv=req.min_clv,
        quadrant_filter=req.quadrant_filter,
    )


@router.get("/campaigns")
def list_campaigns(db: Session = Depends(get_db)):
    rows = db.query(Campaign).order_by(desc(Campaign.id)).all()
    return [
        {
            "id": c.id,
            "name": c.name,
            "target_segment": c.target_segment,
            "risk_threshold": c.risk_threshold,
            "discount_pct": c.discount_pct,
            "target_customer_count": c.target_customer_count,
            "at_risk_revenue": c.at_risk_revenue,
            "projected_saved_revenue": c.projected_saved_revenue,
            "projected_cost": c.projected_cost,
            "projected_roi_pct": c.projected_roi_pct,
            "message_template": c.message_template,
            "status": c.status,
            "created_at": c.created_at.isoformat() if c.created_at else None,
        }
        for c in rows
    ]


@router.post("/campaigns")
def create_campaign(req: CampaignCreateRequest, db: Session = Depends(get_db)):
    customers = _load_active_customers(db)
    sim = simulate_retention_roi(
        customers=customers,
        risk_threshold=req.risk_threshold,
        discount_pct=req.discount_pct,
        expected_save_rate=req.expected_save_rate,
        campaign_fixed_cost=req.campaign_fixed_cost,
        min_clv=req.min_clv,
        quadrant_filter=req.quadrant_filter,
    )
    camp = Campaign(
        name=req.name,
        target_segment=req.target_segment,
        risk_threshold=req.risk_threshold,
        discount_pct=req.discount_pct,
        target_customer_count=sim["target_customer_count"],
        at_risk_revenue=sim["at_risk_revenue"],
        projected_saved_revenue=sim["projected_saved_revenue"],
        projected_cost=sim["total_campaign_cost"],
        projected_roi_pct=sim["projected_roi_pct"],
        message_template=req.message_template,
        status="draft",
    )
    db.add(camp)
    db.commit()
    db.refresh(camp)
    return {"id": camp.id, "status": camp.status, "simulation": sim}


@router.patch("/campaigns/{campaign_id}")
def update_campaign_status(
    campaign_id: int,
    req: CampaignStatusUpdate,
    db: Session = Depends(get_db),
):
    camp = db.query(Campaign).filter(Campaign.id == campaign_id).first()
    if camp is None:
        raise HTTPException(status_code=404, detail="Campaign not found.")
    camp.status = req.status
    db.commit()
    return {"id": camp.id, "status": camp.status}


@router.delete("/campaigns/{campaign_id}")
def delete_campaign(campaign_id: int, db: Session = Depends(get_db)):
    camp = db.query(Campaign).filter(Campaign.id == campaign_id).first()
    if camp is None:
        raise HTTPException(status_code=404, detail="Campaign not found.")
    db.delete(camp)
    db.commit()
    return {"deleted": True, "id": campaign_id}
