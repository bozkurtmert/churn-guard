from typing import Any
from pydantic import BaseModel, Field


class ColumnMapping(BaseModel):
    customer_id: str
    invoice_date: str
    total_amount: str | None = None
    quantity: str | None = None
    unit_price: str | None = None
    invoice_id: str | None = None
    product_category: str | None = None
    country: str | None = None
    customer_name: str | None = None
    customer_email: str | None = None


class SqlImportRequest(BaseModel):
    connection_url: str = Field(..., description="SQLAlchemy URI, e.g. sqlite:///path/to/erp.db or postgresql://...")
    query: str = Field(default="SELECT * FROM transactions LIMIT 50000")
    dataset_name: str = Field(default="SQL Database Import")
    mapping: ColumnMapping | None = None
    auto_train: bool = True


class LiveTransactionItem(BaseModel):
    customer_id: str
    invoice_id: str | None = None
    invoice_date: str
    total_amount: float | None = None
    quantity: float = 1.0
    unit_price: float = 0.0
    product_category: str = "General"
    country: str = "Unknown"
    customer_name: str | None = None
    customer_email: str | None = None


class LiveIngestRequest(BaseModel):
    transactions: list[LiveTransactionItem]
    retrain: bool = False


class TrainRequest(BaseModel):
    dataset_id: int | None = None
    churn_window_days: int = Field(default=60, ge=14, le=365)


class SinglePredictRequest(BaseModel):
    recency_days: float = Field(..., ge=0)
    frequency: int = Field(..., ge=1)
    monetary_total: float = Field(..., ge=0)
    avg_order_value: float = Field(..., ge=0)
    tenure_days: float = Field(default=180, ge=0)
    avg_days_between_orders: float = Field(default=30, ge=0)
    spend_trend_ratio: float = Field(default=1.0, ge=0, le=4.0)
    freq_trend_ratio: float = Field(default=1.0, ge=0, le=4.0)
    category_diversity: int = Field(default=2, ge=1)
    return_rate: float = Field(default=0.0, ge=0, le=1.0)
    max_single_order: float | None = None


class SimulatorRequest(BaseModel):
    risk_threshold: float = Field(default=0.65, ge=0.1, le=0.95)
    discount_pct: float = Field(default=15.0, ge=0.0, le=60.0)
    expected_save_rate: float = Field(default=0.28, ge=0.05, le=0.80)
    campaign_fixed_cost: float = Field(default=250.0, ge=0.0)
    min_clv: float = Field(default=0.0, ge=0.0)
    quadrant_filter: str | None = None


class CampaignCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=200)
    target_segment: str = "VIP Rescue"
    risk_threshold: float = Field(default=0.65, ge=0.1, le=0.95)
    discount_pct: float = Field(default=15.0, ge=0.0, le=60.0)
    expected_save_rate: float = Field(default=0.28, ge=0.05, le=0.80)
    campaign_fixed_cost: float = Field(default=250.0, ge=0.0)
    min_clv: float = Field(default=0.0, ge=0.0)
    quadrant_filter: str | None = None
    message_template: str = ""


class CampaignStatusUpdate(BaseModel):
    status: str = Field(..., pattern="^(draft|active|completed)$")


class CategoryRule(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    keywords: list[str] = Field(default_factory=list)


class CategoryTestRequest(BaseModel):
    product_text: str
    rules: list[CategoryRule] | None = None
    category_mode: str | None = Field(default=None, pattern="^(column_only|rules_only|column_or_rules)$")


class DemoModeUpdate(BaseModel):
    demo_mode_enabled: bool | None = None
    demo_banner_dismissed: bool | None = None


class TeamGroup(BaseModel):
    name: str
    emails: list[str] = Field(default_factory=list)


LANG_PATTERN = "^(en|tr|de|ru|ar|zh|ja|es|fr|it)$"


class WorkspaceConfigUpdate(BaseModel):
    company_name: str = Field(default="ChurnGuard Workspace", min_length=1, max_length=200)
    default_language: str = Field(default="en", pattern=LANG_PATTERN)
    currency: str = Field(default="USD", pattern="^(USD|TRY|EUR|GBP|RUB|AED|SAR|CNY|JPY)$")
    setup_completed: bool = True
    churn_window_days: int = Field(default=60, ge=14, le=365)
    high_risk_threshold: float = Field(default=0.65, ge=0.20, le=0.95)
    vip_clv_percentile: float = Field(default=0.60, ge=0.30, le=0.95)
    category_mode: str = Field(default="column_or_rules", pattern="^(column_only|rules_only|column_or_rules)$")
    category_rules: list[CategoryRule] | None = None
    segment_labels: dict[str, str] | None = None
    quadrant_labels: dict[str, str] | None = None


class SmtpConfigUpdate(BaseModel):
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = Field(default=587, ge=1, le=65535)
    username: str = ""
    password: str | None = None  # None means keep existing password
    use_tls: bool = True
    from_email: str = "analytics@company.com"
    from_name: str = "ChurnGuard Analytics"
    recipients: list[str] = Field(default_factory=list)
    team_groups: list[TeamGroup] | None = None
    apply_to_all_employees: bool = True
    locked_by_admin: bool = False
    schedule_frequency: str = Field(default="weekly", pattern="^(manual|daily|weekly)$")
    alert_threshold: float = Field(default=0.70, ge=0.1, le=0.95)


class SendReportRequest(BaseModel):
    recipients: list[str] | None = None
    language: str = Field(default="en", pattern=LANG_PATTERN)
    dry_run: bool = False
    include_top_n: int = Field(default=8, ge=3, le=25)
    report_type: str = Field(default="executive_summary", pattern="^(executive_summary|high_risk_alert)$")
    custom_note: str | None = None


class OfferGenerateRequest(BaseModel):
    language: str = Field(default="en", pattern=LANG_PATTERN)
    max_discount_pct: int = Field(default=25, ge=5, le=50)
    use_llm: bool = False
    tone: str = Field(default="balanced", pattern="^(balanced|concierge|urgency|value_add)$")


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)


class SmtpTestRequest(BaseModel):
    smtp_host: str | None = None
    smtp_port: int | None = Field(default=None, ge=1, le=65535)
    username: str | None = None
    password: str | None = None
    use_tls: bool | None = None


class GenericResponse(BaseModel):
    status: str
    data: Any
