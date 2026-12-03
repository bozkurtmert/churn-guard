from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text

from app.api import auth, customers, dashboard, data_ingest, email_reports, ml_ops, retention, workspace
from app.config import settings
from app.core.pipeline_service import bootstrap_demo_environment
from app.database import Base, SessionLocal, engine


def _ensure_schema_migrations():
    """Add new columns safely to existing SQLite tables without dropping user data."""
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    if "smtp_configs" in tables:
        existing_cols = {c["name"] for c in inspector.get_columns("smtp_configs")}
        migrations = [
            ("team_groups_json", "TEXT DEFAULT '[]'"),
            ("apply_to_all_employees", "BOOLEAN DEFAULT 1"),
            ("locked_by_admin", "BOOLEAN DEFAULT 0"),
        ]
        with engine.begin() as conn:
            for col_name, col_def in migrations:
                if col_name not in existing_cols:
                    conn.execute(text(f"ALTER TABLE smtp_configs ADD COLUMN {col_name} {col_def}"))

    if "workspace_configs" in tables:
        existing_ws = {c["name"] for c in inspector.get_columns("workspace_configs")}
        ws_migrations = [
            ("churn_window_days", "INTEGER DEFAULT 60"),
            ("high_risk_threshold", "FLOAT DEFAULT 0.65"),
            ("vip_clv_percentile", "FLOAT DEFAULT 0.60"),
            ("category_mode", "VARCHAR(30) DEFAULT 'column_or_rules'"),
            ("category_rules_json", "TEXT DEFAULT '[]'"),
            ("demo_mode_enabled", "BOOLEAN DEFAULT 1"),
            ("demo_banner_dismissed", "BOOLEAN DEFAULT 0"),
        ]
        with engine.begin() as conn:
            for col_name, col_def in ws_migrations:
                if col_name not in existing_ws:
                    conn.execute(text(f"ALTER TABLE workspace_configs ADD COLUMN {col_name} {col_def}"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    _ensure_schema_migrations()
    db = SessionLocal()
    try:
        bootstrap_demo_environment(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="ChurnGuard Decision Intelligence API",
    description=(
        "End-to-end Customer Churn Prediction, CLV Prioritization, Retention ROI Simulation, "
        "Multi-Format Data Ingestion (CSV, Excel, JSON, Parquet, SQL), MLOps Drift Monitoring, "
        "and Corporate SMTP Executive Reporting."
    ),
    version=settings.app_version,
    lifespan=lifespan,
)

allowed_origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    return response

app.include_router(auth.router)
app.include_router(dashboard.router)
app.include_router(customers.router)
app.include_router(data_ingest.router)
app.include_router(ml_ops.router)
app.include_router(retention.router)
app.include_router(email_reports.router)
app.include_router(workspace.router)


@app.get("/api/health", tags=["System"])
def health_check():
    return {
        "status": "ok",
        "app": settings.app_name,
        "version": settings.app_version,
    }
