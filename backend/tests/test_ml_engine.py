from pathlib import Path

from app.core.email_service import render_executive_email_html
from app.core.features import compute_cohort_heatmap
from app.core.ingestion import normalize_and_validate
from app.core.ml_engine import predict_single_customer, score_customers, train_and_benchmark
from app.core.retention import (
    assign_priority_quadrants,
    build_default_action,
    generate_personalized_offer,
    simulate_retention_roi,
)
from app.data.generator import generate_realistic_retail_dataset


def test_end_to_end_ml_and_retention_pipeline(tmp_path: Path):
    raw_df = generate_realistic_retail_dataset(n_customers=180, seed=7)
    clean_df, qr = normalize_and_validate(raw_df)
    assert qr["health_score"] >= 80
    assert qr["unique_customers"] >= 150

    # Cohort heatmap
    cohorts = compute_cohort_heatmap(clean_df)
    assert len(cohorts) >= 3
    assert cohorts[0]["retention"][0] == 100.0

    # Train & benchmark
    result = train_and_benchmark(
        tx_df=clean_df,
        model_dir=str(tmp_path),
        run_tag="test",
        churn_window_days=60,
    )
    assert result["metrics"]["roc_auc"] >= 0.65
    assert len(result["comparison"]) == 3
    assert len(result["feature_importance"]) > 0
    assert "overall_status" in result["drift_report"]

    # Score & Explainability
    scored = score_customers(result["bundle"], result["live_features"], high_risk_threshold=0.65)
    scored["priority_quadrant"] = assign_priority_quadrants(scored, high_risk_threshold=0.65)
    assert len(scored) >= 150
    assert scored["churn_probability"].between(0, 1).all()
    assert len(scored.iloc[0]["risk_drivers"]) >= 1
    high_count = int((scored["risk_tier"] == "High").sum())
    quad_high_count = int(scored["priority_quadrant"].isin(["vip_rescue", "automated_winback"]).sum())
    assert high_count == quad_high_count

    # Single customer inference
    pred = predict_single_customer(
        result["bundle"],
        {
            "recency_days": 95,
            "frequency": 2,
            "monetary_total": 300,
            "avg_order_value": 150,
            "tenure_days": 200,
            "avg_days_between_orders": 60,
            "spend_trend_ratio": 0.3,
            "freq_trend_ratio": 0.4,
            "category_diversity": 1,
            "return_rate": 0.25,
        },
    )
    assert 0.0 <= pred["churn_probability"] <= 1.0
    assert len(pred["top_drivers"]) >= 1

    # ROI simulation & HTML Email rendering
    records = scored.to_dict(orient="records")
    for r in records:
        r["recommended_action"] = build_default_action(r)

    sim = simulate_retention_roi(records, risk_threshold=0.5, discount_pct=15, expected_save_rate=0.3)
    assert sim["target_customer_count"] > 0

    subject, html = render_executive_email_html(
        summary={
            "at_risk_revenue": 42000.0,
            "high_risk_count": 35,
            "vip_rescue_count": 12,
            "avg_churn_risk": 0.48,
            "model_name": result["best_model_name"],
            "roc_auc": result["metrics"]["roc_auc"],
        },
        top_customers=records[:5],
        language="tr",
    )
    assert "ChurnGuard" in subject
    assert "Müşteri Kayıp Riski" in html

    # Verify offer tone variations produce distinct messages
    sample_cust = records[0]
    bal = generate_personalized_offer(sample_cust, language="en", tone="balanced")
    conc = generate_personalized_offer(sample_cust, language="en", tone="concierge")
    assert bal["message_en"] != conc["message_en"]


def test_dormant_customer_trend_and_winback_copy():
    import pandas as pd
    from app.core.features import build_customer_features
    from app.core.ml_engine import _describe_driver

    tx = pd.DataFrame([
        {
            "customer_id": "C900",
            "customer_name": "Dormant Buyer",
            "customer_email": "dormant@example.com",
            "invoice_id": "INV-900",
            "invoice_date": pd.Timestamp("2025-01-10"),
            "quantity": 1.0,
            "unit_price": 200.0,
            "total_amount": 200.0,
            "product_category": "Electronics",
            "country": "Turkey",
            "is_return": False,
        },
        {
            "customer_id": "C901",
            "customer_name": "Recent Buyer",
            "customer_email": "recent@example.com",
            "invoice_id": "INV-901",
            "invoice_date": pd.Timestamp("2026-11-20"),
            "quantity": 1.0,
            "unit_price": 150.0,
            "total_amount": 150.0,
            "product_category": "Electronics",
            "country": "Turkey",
            "is_return": False,
        },
    ])
    feats = build_customer_features(tx, pd.Timestamp("2026-11-25")).set_index("customer_id")
    assert feats.loc["C900", "spend_trend_ratio"] == 0.0
    assert feats.loc["C900", "freq_trend_ratio"] == 0.0

    drv = _describe_driver("spend_trend_ratio", 0.0, 1.0, 0.25, currency="TRY")
    assert "dormant" in drv["reason_en"].lower()
    assert "pasif" in drv["reason_tr"].lower()

    money_drv = _describe_driver("max_single_order", 200.0, 150.0, 0.1, currency="TRY")
    assert "₺200" in money_drv["reason_tr"]
    assert "tipik:" in money_drv["reason_tr"]

    offer = generate_personalized_offer(
        {
            "customer_name": "Dormant Buyer",
            "favorite_category": "Electronics",
            "priority_quadrant": "automated_winback",
            "recency_days": 300,
            "return_rate": 0.0,
            "predicted_clv": 250.0,
            "churn_probability": 0.85,
        },
        language="tr",
        tone="concierge",
        currency="TRY",
    )
    assert "hoş geldiniz" not in offer["message_tr"].lower()
    assert "geri dönüş" in offer["message_tr"].lower()


def test_localized_email_dates_across_languages():
    records = [{
        "customer_id": "C1",
        "customer_name": "Test User",
        "favorite_category": "Home",
        "churn_probability": 0.8,
        "predicted_clv": 500.0,
        "risk_drivers": [],
        "recommended_action": {"title_en": "Win-Back", "title_tr": "Geri Kazanım"},
    }]
    summary = {
        "at_risk_revenue": 1000.0,
        "high_risk_count": 5,
        "vip_rescue_count": 2,
        "avg_churn_risk": 0.5,
        "model_name": "Logistic Regression",
        "roc_auc": 0.85,
    }
    subj_tr, html_tr = render_executive_email_html(summary, records, language="tr", currency="JPY")
    subj_en, _ = render_executive_email_html(summary, records, language="en", currency="USD")
    subj_ja, _ = render_executive_email_html(summary, records, language="ja", currency="JPY")
    assert "¥1.000" in subj_tr
    assert "Lojistik Regresyon" in html_tr
    assert "$1,000" in subj_en
    assert "¥1,000" in subj_ja
    assert "年" in subj_ja
    # Turkish subject should not leak English 3-letter month abbreviations like Dec/Nov
    assert " Dec " not in subj_tr and " Nov " not in subj_tr
