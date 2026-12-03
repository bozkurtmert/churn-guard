import io
import json
import pandas as pd
import pytest

from app.core.ingestion import (
    find_all_category_matches,
    load_dataframe_from_bytes,
    load_dataframe_from_sql,
    normalize_and_validate,
    suggest_column_mapping,
)


def _sample_df():
    return pd.DataFrame([
        {
            "InvoiceNo": "INV-1",
            "CustomerID": "C100",
            "InvoiceDate": "2026-01-10",
            "Quantity": 2,
            "UnitPrice": 50.0,
            "TotalAmount": 100.0,
            "ProductCategory": "Electronics",
            "Country": "Turkey",
        },
        {
            "InvoiceNo": "C1",
            "CustomerID": "C100",
            "InvoiceDate": "2026-01-15",
            "Quantity": -1,
            "UnitPrice": 50.0,
            "TotalAmount": -50.0,
            "ProductCategory": "Electronics",
            "Country": "Turkey",
        },
        {
            "InvoiceNo": "INV-2",
            "CustomerID": "C101",
            "InvoiceDate": "2026-06-20",
            "Quantity": 1,
            "UnitPrice": 120.0,
            "TotalAmount": 120.0,
            "ProductCategory": "Home",
            "Country": "Germany",
        },
    ])


def test_turkish_semicolon_csv_and_auto_mapping():
    csv_text = (
        "FaturaNo;MusteriID;SiparisTarihi;ToplamTutar;Kategori;Ulke\n"
        "F001;M1;2026-02-01;1.250,50 TL;Elektronik;Turkiye\n"
        "F002;M2;2026-05-10;320,00 TL;Moda;Turkiye\n"
    )
    df, source_type = load_dataframe_from_bytes("erp_export.csv", csv_text.encode("utf-8"))
    assert source_type == "csv"
    assert len(df) == 2

    mapping = suggest_column_mapping(list(df.columns))
    assert mapping["customer_id"] == "MusteriID"
    assert mapping["invoice_date"] == "SiparisTarihi"
    assert mapping["total_amount"] == "ToplamTutar"

    clean, qr = normalize_and_validate(df)
    assert len(clean) == 2
    assert clean.iloc[0]["total_amount"] == pytest.approx(1250.50)
    assert qr["health_score"] > 0


def test_excel_json_parquet_loaders():
    df = _sample_df()

    # Excel
    xlsx_buf = io.BytesIO()
    df.to_excel(xlsx_buf, index=False, engine="openpyxl")
    df_x, src_x = load_dataframe_from_bytes("sales.xlsx", xlsx_buf.getvalue())
    assert src_x == "excel" and len(df_x) == 3

    # Nested JSON
    json_bytes = json.dumps({"transactions": df.to_dict(orient="records")}).encode("utf-8")
    df_j, src_j = load_dataframe_from_bytes("orders.json", json_bytes)
    assert src_j == "json" and len(df_j) == 3

    # Parquet
    pq_buf = io.BytesIO()
    df.to_parquet(pq_buf, index=False, engine="pyarrow")
    df_p, src_p = load_dataframe_from_bytes("warehouse.parquet", pq_buf.getvalue())
    assert src_p == "parquet" and len(df_p) == 3

    clean, qr = normalize_and_validate(df_p)
    assert qr["return_rows_detected"] == 1
    assert qr["unique_customers"] == 2


def test_custom_category_auto_classification():
    df = pd.DataFrame([
        {
            "CustomerID": "C1",
            "InvoiceDate": "2026-03-01",
            "TotalAmount": 1200,
            "Product": "Samsung Hızlı Şarj Adaptörü 25W",
        },
        {
            "CustomerID": "C2",
            "InvoiceDate": "2026-03-05",
            "TotalAmount": 2400,
            "Product": "Nike Air Koşu Ayakkabısı 42",
        },
        {
            "CustomerID": "C3",
            "InvoiceDate": "2026-03-07",
            "TotalAmount": 150,
            "Product": "Özel Hediyelik Kupa",
        },
    ])
    rules = [
        {"name": "Elektronik", "keywords": ["şarj", "telefon", "laptop"]},
        {"name": "Giyim & Ayakkabı", "keywords": ["ayakkabı", "tişört", "ceket"]},
    ]
    clean, qr = normalize_and_validate(df, category_rules=rules, category_mode="rules_only")
    assert list(clean["product_category"]) == ["Elektronik", "Giyim & Ayakkabı", "Other"]
    assert qr["auto_classified_rows"] == 2

    # Multi-category conflict detection when two different product types appear in one test string
    conflict_rules = [
        {"name": "Elektronik", "keywords": ["telefon", "şarj"]},
        {"name": "Kozmetik", "keywords": ["yüz temizleme", "krem"]},
    ]
    matches = find_all_category_matches("telefon ve yüz temizleme jeli", conflict_rules)
    assert len(matches) == 2
    assert {m["category"] for m in matches} == {"Elektronik", "Kozmetik"}


def test_sql_import_blocks_destructive_queries():
    with pytest.raises(ValueError, match="SELECT"):
        load_dataframe_from_sql("sqlite:///:memory:", "DROP TABLE transactions")

    with pytest.raises(ValueError, match="forbidden"):
        load_dataframe_from_sql("sqlite:///:memory:", "SELECT * FROM tx; DELETE FROM tx")

    with pytest.raises(ValueError, match="forbidden"):
        load_dataframe_from_sql("sqlite:///:memory:", "SELECT * FROM tx -- comment")

    with pytest.raises(ValueError, match="forbidden"):
        load_dataframe_from_sql("sqlite:///:memory:", "WITH x AS (SELECT 1) PRAGMA table_info(tx)")

    cte_df = load_dataframe_from_sql("sqlite:///:memory:", "WITH cte AS (SELECT 42 AS val) SELECT val FROM cte")
    assert len(cte_df) == 1
    assert int(cte_df.iloc[0]["val"]) == 42


def test_c_prefixed_customer_without_invoice_col_not_marked_return():
    df = pd.DataFrame([
        {"CustomerID": "C1", "InvoiceDate": "2026-03-01", "TotalAmount": 250.0},
        {"CustomerID": "C200", "InvoiceDate": "2026-04-01", "TotalAmount": 180.0},
    ])
    clean, qr = normalize_and_validate(df)
    assert qr["return_rows_detected"] == 0
    assert not clean["is_return"].any()
    assert clean["invoice_id"].str.startswith("INV_").all()


def test_sql_import_blocks_internal_app_database():
    from sqlalchemy.engine import make_url
    from app.config import settings

    app_db_path = make_url(settings.database_url).database
    with pytest.raises(ValueError, match="internal database"):
        load_dataframe_from_sql(f"sqlite:///{app_db_path}", "SELECT * FROM users")
