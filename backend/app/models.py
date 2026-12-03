from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class DatasetUpload(Base):
    __tablename__ = "dataset_uploads"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    source_type: Mapped[str] = mapped_column(String(40), nullable=False)  # demo, csv, excel, json, parquet, sql, api
    row_count: Mapped[int] = mapped_column(Integer, default=0)
    customer_count: Mapped[int] = mapped_column(Integer, default=0)
    health_score: Mapped[float] = mapped_column(Float, default=100.0)
    quality_report_json: Mapped[str] = mapped_column(Text, default="{}")
    date_min: Mapped[str | None] = mapped_column(String(40), nullable=True)
    date_max: Mapped[str | None] = mapped_column(String(40), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Transaction(Base):
    __tablename__ = "transactions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    dataset_id: Mapped[int] = mapped_column(Integer, ForeignKey("dataset_uploads.id"), index=True)
    customer_id: Mapped[str] = mapped_column(String(120), index=True)
    customer_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    customer_email: Mapped[str | None] = mapped_column(String(200), nullable=True)
    invoice_id: Mapped[str] = mapped_column(String(120), index=True)
    invoice_date: Mapped[datetime] = mapped_column(DateTime, index=True)
    quantity: Mapped[float] = mapped_column(Float, default=1.0)
    unit_price: Mapped[float] = mapped_column(Float, default=0.0)
    total_amount: Mapped[float] = mapped_column(Float, default=0.0)
    product_category: Mapped[str] = mapped_column(String(120), default="General")
    country: Mapped[str] = mapped_column(String(80), default="Unknown")
    is_return: Mapped[bool] = mapped_column(Boolean, default=False)


class ModelRun(Base):
    __tablename__ = "model_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    dataset_id: Mapped[int] = mapped_column(Integer, ForeignKey("dataset_uploads.id"), index=True)
    best_model_name: Mapped[str] = mapped_column(String(100), nullable=False)
    churn_window_days: Mapped[int] = mapped_column(Integer, default=60)
    roc_auc: Mapped[float] = mapped_column(Float, default=0.0)
    pr_auc: Mapped[float] = mapped_column(Float, default=0.0)
    f1_score: Mapped[float] = mapped_column(Float, default=0.0)
    precision_score: Mapped[float] = mapped_column(Float, default=0.0)
    recall_score: Mapped[float] = mapped_column(Float, default=0.0)
    brier_score: Mapped[float] = mapped_column(Float, default=0.0)
    train_size: Mapped[int] = mapped_column(Integer, default=0)
    test_size: Mapped[int] = mapped_column(Integer, default=0)
    churn_rate: Mapped[float] = mapped_column(Float, default=0.0)
    model_comparison_json: Mapped[str] = mapped_column(Text, default="[]")
    feature_importance_json: Mapped[str] = mapped_column(Text, default="[]")
    baseline_stats_json: Mapped[str] = mapped_column(Text, default="{}")
    drift_report_json: Mapped[str] = mapped_column(Text, default="{}")
    artifact_path: Mapped[str] = mapped_column(String(300), default="")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class CustomerScore(Base):
    __tablename__ = "customer_scores"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    model_run_id: Mapped[int] = mapped_column(Integer, ForeignKey("model_runs.id"), index=True)
    customer_id: Mapped[str] = mapped_column(String(120), index=True)
    customer_name: Mapped[str] = mapped_column(String(160), default="Customer")
    customer_email: Mapped[str] = mapped_column(String(200), default="")
    country: Mapped[str] = mapped_column(String(80), default="Unknown")
    favorite_category: Mapped[str] = mapped_column(String(120), default="General")

    churn_probability: Mapped[float] = mapped_column(Float, index=True)
    risk_tier: Mapped[str] = mapped_column(String(20), index=True)  # High, Medium, Low
    rfm_segment: Mapped[str] = mapped_column(String(50), index=True)
    priority_quadrant: Mapped[str] = mapped_column(String(40), index=True)

    recency_days: Mapped[float] = mapped_column(Float, default=0.0)
    frequency: Mapped[int] = mapped_column(Integer, default=0)
    monetary_total: Mapped[float] = mapped_column(Float, default=0.0)
    avg_order_value: Mapped[float] = mapped_column(Float, default=0.0)
    predicted_clv: Mapped[float] = mapped_column(Float, default=0.0)
    return_rate: Mapped[float] = mapped_column(Float, default=0.0)
    spend_trend_ratio: Mapped[float] = mapped_column(Float, default=1.0)
    tenure_days: Mapped[float] = mapped_column(Float, default=0.0)

    risk_drivers_json: Mapped[str] = mapped_column(Text, default="[]")
    recommended_action_json: Mapped[str] = mapped_column(Text, default="{}")
    last_purchase_date: Mapped[str | None] = mapped_column(String(40), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Campaign(Base):
    __tablename__ = "campaigns"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    target_segment: Mapped[str] = mapped_column(String(80), default="All High Risk")
    risk_threshold: Mapped[float] = mapped_column(Float, default=0.65)
    discount_pct: Mapped[float] = mapped_column(Float, default=15.0)
    target_customer_count: Mapped[int] = mapped_column(Integer, default=0)
    at_risk_revenue: Mapped[float] = mapped_column(Float, default=0.0)
    projected_saved_revenue: Mapped[float] = mapped_column(Float, default=0.0)
    projected_cost: Mapped[float] = mapped_column(Float, default=0.0)
    projected_roi_pct: Mapped[float] = mapped_column(Float, default=0.0)
    message_template: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(30), default="draft")  # draft, active, completed
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    email: Mapped[str] = mapped_column(String(200), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    role: Mapped[str] = mapped_column(String(30), default="analyst", index=True)  # admin, analyst
    password_hash: Mapped[str] = mapped_column(String(300), nullable=False)
    preferred_language: Mapped[str | None] = mapped_column(String(10), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class WorkspaceConfig(Base):
    __tablename__ = "workspace_configs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    company_name: Mapped[str] = mapped_column(String(200), default="ChurnGuard Workspace")
    default_language: Mapped[str] = mapped_column(String(10), default="en")
    currency: Mapped[str] = mapped_column(String(10), default="USD")
    setup_completed: Mapped[bool] = mapped_column(Boolean, default=False)
    churn_window_days: Mapped[int] = mapped_column(Integer, default=60)
    high_risk_threshold: Mapped[float] = mapped_column(Float, default=0.65)
    vip_clv_percentile: Mapped[float] = mapped_column(Float, default=0.60)  # Top 40% CLV = VIP by default
    category_mode: Mapped[str] = mapped_column(String(30), default="column_or_rules")  # column_only, rules_only, column_or_rules
    category_rules_json: Mapped[str] = mapped_column(Text, default="[]")
    demo_mode_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    demo_banner_dismissed: Mapped[bool] = mapped_column(Boolean, default=False)
    segment_labels_json: Mapped[str] = mapped_column(Text, default="{}")
    quadrant_labels_json: Mapped[str] = mapped_column(Text, default="{}")
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class SmtpConfig(Base):
    __tablename__ = "smtp_configs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    smtp_host: Mapped[str] = mapped_column(String(200), default="smtp.gmail.com")
    smtp_port: Mapped[int] = mapped_column(Integer, default=587)
    username: Mapped[str] = mapped_column(String(200), default="")
    password: Mapped[str] = mapped_column(String(300), default="")
    use_tls: Mapped[bool] = mapped_column(Boolean, default=True)
    from_email: Mapped[str] = mapped_column(String(200), default="analytics@company.com")
    from_name: Mapped[str] = mapped_column(String(120), default="ChurnGuard Analytics")
    recipients_json: Mapped[str] = mapped_column(Text, default='["ceo@company.com", "crm-lead@company.com"]')
    team_groups_json: Mapped[str] = mapped_column(
        Text,
        default='[{"name":"Executive Board","emails":["ceo@company.com","cfo@company.com"]},{"name":"CRM & Retention Team","emails":["crm-lead@company.com","marketing@company.com"]}]',
    )
    apply_to_all_employees: Mapped[bool] = mapped_column(Boolean, default=True)
    locked_by_admin: Mapped[bool] = mapped_column(Boolean, default=False)
    schedule_frequency: Mapped[str] = mapped_column(String(30), default="weekly")  # manual, daily, weekly
    alert_threshold: Mapped[float] = mapped_column(Float, default=0.70)
    is_configured: Mapped[bool] = mapped_column(Boolean, default=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class EmailLog(Base):
    __tablename__ = "email_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    subject: Mapped[str] = mapped_column(String(300), nullable=False)
    recipients_json: Mapped[str] = mapped_column(Text, default="[]")
    report_type: Mapped[str] = mapped_column(String(60), default="executive_summary")
    status: Mapped[str] = mapped_column(String(30), default="dry_run")  # sent, dry_run, failed
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    summary_json: Mapped[str] = mapped_column(Text, default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
