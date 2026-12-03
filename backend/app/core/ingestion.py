from __future__ import annotations

import csv
import io
import json
import re
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from app.config import settings

SUPPORTED_EXTENSIONS = {".csv", ".tsv", ".xlsx", ".xls", ".json", ".jsonl", ".parquet"}

COLUMN_ALIASES: dict[str, list[str]] = {
    "customer_id": [
        "customer_id", "customerid", "customer id", "cust_id", "custid",
        "musteri_id", "musteri_no", "musterino", "musteri", "user_id", "userid",
        "client_id", "account_id", "member_id", "buyer_id",
    ],
    "invoice_date": [
        "invoice_date", "invoicedate", "invoice date", "order_date", "orderdate",
        "order date", "purchase_date", "transaction_date", "tarih", "siparis_tarihi",
        "fatura_tarihi", "islem_tarihi", "date", "timestamp", "created_at",
    ],
    "total_amount": [
        "total_amount", "totalamount", "total amount", "amount", "total", "revenue",
        "sales", "net_amount", "order_total", "line_total", "tutar", "toplam_tutar",
        "toplam", "net_tutar", "satis_tutari", "spent",
    ],
    "quantity": [
        "quantity", "qty", "units", "count", "adet", "miktar", "item_count",
    ],
    "unit_price": [
        "unit_price", "unitprice", "unit price", "price", "birim_fiyat", "fiyat", "item_price",
    ],
    "invoice_id": [
        "invoice_id", "invoiceno", "invoice_no", "invoice", "order_id", "orderid",
        "order_no", "transaction_id", "tx_id", "siparis_no", "siparis_id", "fatura_no",
    ],
    "product_category": [
        "product_category", "category", "kategori", "urun_kategorisi", "urun_grubu",
        "department", "product_line", "description", "product", "product_name", "item",
    ],
    "country": [
        "country", "ulke", "region", "market", "city", "sehir", "location",
    ],
    "customer_name": [
        "customer_name", "customername", "name", "full_name", "musteri_adi",
        "ad_soyad", "company_name", "client_name",
    ],
    "customer_email": [
        "customer_email", "email", "e_mail", "eposta", "e_posta", "mail", "contact_email",
    ],
}


def _normalize_col_name(name: str) -> str:
    s = str(name).strip().lower()
    tr_map = str.maketrans("çğıöşü", "cgiosu")
    s = s.translate(tr_map)
    s = re.sub(r"[^a-z0-9]+", "_", s).strip("_")
    return s


def suggest_column_mapping(columns: list[str]) -> dict[str, str | None]:
    """Auto-detect canonical ChurnGuard columns from arbitrary EN/TR headers."""
    normalized_lookup = {_normalize_col_name(c): c for c in columns}
    compact_lookup = {_normalize_col_name(c).replace("_", ""): c for c in columns}
    mapping: dict[str, str | None] = {k: None for k in COLUMN_ALIASES}
    used_cols: set[str] = set()

    # Exact & CamelCase-insensitive alias pass
    for canonical, aliases in COLUMN_ALIASES.items():
        for alias in aliases:
            norm_alias = _normalize_col_name(alias)
            compact_alias = norm_alias.replace("_", "")
            matched = normalized_lookup.get(norm_alias) or compact_lookup.get(compact_alias)
            if matched and matched not in used_cols:
                mapping[canonical] = matched
                used_cols.add(matched)
                break

    # Substring fallback pass for unmapped fields
    for canonical, aliases in COLUMN_ALIASES.items():
        if mapping[canonical] is not None:
            continue
        for norm_col, orig_col in normalized_lookup.items():
            if orig_col in used_cols:
                continue
            compact_col = norm_col.replace("_", "")
            if any(_normalize_col_name(a).replace("_", "") in compact_col for a in aliases[:6]):
                mapping[canonical] = orig_col
                used_cols.add(orig_col)
                break

    return mapping


def _decode_bytes(raw: bytes) -> str:
    for encoding in ("utf-8-sig", "utf-8", "cp1254", "latin-1"):
        try:
            return raw.decode(encoding)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="replace")


def _load_csv_bytes(raw: bytes, is_tsv: bool = False) -> pd.DataFrame:
    text_data = _decode_bytes(raw)
    sample = text_data[:8192]
    delimiter = "\t" if is_tsv else ","
    if not is_tsv:
        try:
            dialect = csv.Sniffer().sniff(sample, delimiters=",;|\t")
            delimiter = dialect.delimiter
        except csv.Error:
            # Fallback heuristic: semicolon wins if common in first line
            first_line = sample.splitlines()[0] if sample.splitlines() else ""
            if first_line.count(";") > first_line.count(","):
                delimiter = ";"

    df = pd.read_csv(io.StringIO(text_data), sep=delimiter, low_memory=False)
    return df


def _load_json_bytes(raw: bytes, is_jsonl: bool = False) -> pd.DataFrame:
    text_data = _decode_bytes(raw).strip()
    if is_jsonl or ("\n" in text_data and not text_data.startswith("[") and not text_data.startswith("{")):
        return pd.read_json(io.StringIO(text_data), lines=True)

    try:
        parsed = json.loads(text_data)
    except json.JSONDecodeError:
        return pd.read_json(io.StringIO(text_data), lines=True)

    if isinstance(parsed, list):
        return pd.DataFrame(parsed)
    if isinstance(parsed, dict):
        for key in ("data", "transactions", "orders", "records", "rows", "items"):
            if key in parsed and isinstance(parsed[key], list):
                return pd.DataFrame(parsed[key])
        return pd.DataFrame([parsed])
    raise ValueError("Unsupported JSON structure. Expected an array of objects or a dict with a records list.")


def load_dataframe_from_bytes(filename: str, raw_bytes: bytes) -> tuple[pd.DataFrame, str]:
    """Load CSV, TSV, Excel, JSON, JSONL, or Parquet into a DataFrame."""
    ext = Path(filename).suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise ValueError(
            f"Unsupported file format '{ext}'. Supported formats: {', '.join(sorted(SUPPORTED_EXTENSIONS))}"
        )

    if ext in (".csv", ".tsv"):
        df = _load_csv_bytes(raw_bytes, is_tsv=(ext == ".tsv"))
        source_type = "csv"
    elif ext in (".xlsx", ".xls"):
        df = pd.read_excel(io.BytesIO(raw_bytes), engine="openpyxl")
        source_type = "excel"
    elif ext in (".json", ".jsonl"):
        df = _load_json_bytes(raw_bytes, is_jsonl=(ext == ".jsonl"))
        source_type = "json"
    elif ext == ".parquet":
        df = pd.read_parquet(io.BytesIO(raw_bytes))
        source_type = "parquet"
    else:
        raise ValueError(f"Unsupported format: {ext}")

    if df.empty:
        raise ValueError("Uploaded file contains no rows.")

    df.columns = [str(c).lstrip("\ufeff").strip() for c in df.columns]
    return df, source_type


ALLOWED_SQL_DIALECTS = ("sqlite", "postgresql", "postgres", "mysql", "mariadb", "mssql", "oracle")


def load_dataframe_from_sql(connection_url: str, query: str) -> pd.DataFrame:
    """Safely load transactions from an external SQL database (read-only SELECT / WITH)."""
    conn_str = (connection_url or "").strip()
    scheme = conn_str.split(":", 1)[0].split("+", 1)[0].lower()
    if scheme not in ALLOWED_SQL_DIALECTS:
        raise ValueError(
            f"Unsupported SQL dialect '{scheme}'. Allowed: {', '.join(ALLOWED_SQL_DIALECTS)}."
        )

    if scheme == "sqlite":
        try:
            target_db = make_url(conn_str).database
            app_db = make_url(settings.database_url).database
            if target_db and app_db and target_db != ":memory:":
                if Path(target_db).expanduser().resolve() == Path(app_db).expanduser().resolve():
                    raise ValueError("Access to the application's internal database is forbidden.")
        except ValueError:
            raise
        except Exception:
            pass

    cleaned_query = query.strip().rstrip(";").strip()
    if not re.match(r"^(select|with)\b", cleaned_query, re.IGNORECASE):
        raise ValueError("Only read-only SELECT queries are permitted for SQL imports.")
    if ";" in cleaned_query or "--" in cleaned_query or "/*" in cleaned_query:
        raise ValueError("Query contains forbidden SQL comments or statement separators.")
    if re.search(
        r"\b(drop|delete|update|insert|alter|truncate|attach|detach|pragma|replace|create|grant|revoke|exec|execute|into\s+outfile)\b",
        cleaned_query,
        re.IGNORECASE,
    ):
        raise ValueError("Query contains forbidden SQL keywords.")

    engine = create_engine(connection_url, future=True)
    try:
        with engine.connect() as conn:
            result = conn.execute(text(cleaned_query))
            rows = result.fetchall()
            cols = list(result.keys())
        df = pd.DataFrame(rows, columns=cols)
    finally:
        engine.dispose()

    if df.empty:
        raise ValueError("SQL query returned 0 rows.")
    return df


def _parse_numeric_series(series: pd.Series) -> pd.Series:
    """Parse numeric columns handling $, €, TL, thousands separators, and European decimal commas."""
    if pd.api.types.is_numeric_dtype(series):
        return pd.to_numeric(series, errors="coerce")

    cleaned = series.astype(str).str.strip()
    cleaned = cleaned.str.replace(r"[\$€£₺₽¥]|TL|USD|EUR|GBP|RUB|AED|SAR|CNY|JPY", "", regex=True).str.strip()

    # Detect European format (e.g. 1.250,50 or 45,90)
    has_comma_decimal = cleaned.str.contains(r"^\-?\d[\d\.]*,\d{1,4}$", regex=True, na=False).mean() > 0.3
    if has_comma_decimal:
        cleaned = cleaned.str.replace(".", "", regex=False).str.replace(",", ".", regex=False)
    else:
        cleaned = cleaned.str.replace(",", "", regex=False)

    return pd.to_numeric(cleaned, errors="coerce")


def preview_dataframe(df: pd.DataFrame, max_rows: int = 8) -> dict[str, Any]:
    columns = [str(c) for c in df.columns]
    suggested = suggest_column_mapping(columns)
    sample_df = df.head(max_rows).copy()
    sample_rows = json.loads(sample_df.to_json(orient="records", date_format="iso"))
    return {
        "row_count": int(len(df)),
        "column_count": len(columns),
        "columns": columns,
        "suggested_mapping": suggested,
        "sample_rows": sample_rows,
    }


def _normalize_text_for_match(text: str) -> str:
    s = str(text or "").strip().lower()
    return s.translate(str.maketrans("çğıöşü", "cgiosu"))


def find_all_category_matches(
    raw_value: str,
    rules: list[dict[str, Any]] | None,
) -> list[dict[str, Any]]:
    """
    Evaluate ALL company-defined category rules against a product string.
    Returns every matching category along with all matched keywords, sorted by specificity.
    """
    cleaned = str(raw_value or "").strip()
    if not cleaned or not rules:
        return []

    haystack = _normalize_text_for_match(cleaned)
    matches: list[dict[str, Any]] = []
    for idx, rule in enumerate(rules):
        cat_name = str(rule.get("name", "")).strip()
        if not cat_name:
            continue
        keywords = rule.get("keywords") or []
        all_terms = [cat_name, *keywords]
        hit_terms: list[str] = []
        seen_norm: set[str] = set()
        for kw in all_terms:
            norm_kw = _normalize_text_for_match(str(kw))
            if norm_kw and norm_kw not in seen_norm and norm_kw in haystack:
                seen_norm.add(norm_kw)
                hit_terms.append(str(kw).strip())
        if hit_terms:
            has_exact_full = any(_normalize_text_for_match(t) == haystack for t in hit_terms)
            matches.append({
                "category": cat_name,
                "matched_keywords": hit_terms,
                "exact_full": has_exact_full,
                "score": (1 if has_exact_full else 0, len(hit_terms), max(len(t) for t in hit_terms), -idx),
            })

    matches.sort(key=lambda m: m["score"], reverse=True)
    # If an exact full-phrase override rule exists (e.g. user resolved a conflict explicitly), prefer exact match(es)
    exact_matches = [m for m in matches if m["exact_full"]]
    final_matches = exact_matches if exact_matches else matches
    return [
        {"category": m["category"], "matched_keywords": m["matched_keywords"]}
        for m in final_matches
    ]


def classify_product_category_detailed(
    raw_value: str,
    rules: list[dict[str, Any]] | None,
    mode: str = "column_or_rules",
) -> tuple[str, bool, str | None]:
    """
    Classify raw product/category text using company-defined category taxonomy rules.
    Returns (category_name, matched_by_rule, matched_keyword).
    """
    cleaned = str(raw_value or "").strip()
    if mode == "column_only" or not rules:
        return (cleaned if cleaned else "Uncategorized", False, None)

    matches = find_all_category_matches(cleaned, rules)
    if matches:
        best = matches[0]
        return (best["category"], True, best["matched_keywords"][0])

    if mode == "rules_only":
        return ("Other", False, None)
    return (cleaned if cleaned else "Uncategorized", False, None)


def classify_product_category(
    raw_value: str,
    rules: list[dict[str, Any]] | None,
    mode: str = "column_or_rules",
) -> tuple[str, bool]:
    cat, matched, _ = classify_product_category_detailed(raw_value, rules, mode)
    return (cat, matched)


def normalize_and_validate(
    df: pd.DataFrame,
    mapping: dict[str, str | None] | None = None,
    category_rules: list[dict[str, Any]] | None = None,
    category_mode: str = "column_or_rules",
) -> tuple[pd.DataFrame, dict[str, Any]]:
    """
    Normalize raw multi-format transaction data into ChurnGuard canonical schema
    and produce an enterprise Data Quality & Health Scorecard.
    """
    auto_map = suggest_column_mapping([str(c) for c in df.columns])
    final_map = {**auto_map, **{k: v for k, v in (mapping or {}).items() if v}}

    if not final_map.get("customer_id") or final_map["customer_id"] not in df.columns:
        raise ValueError("Could not detect 'customer_id' column. Please map it explicitly.")
    if not final_map.get("invoice_date") or final_map["invoice_date"] not in df.columns:
        raise ValueError("Could not detect 'invoice_date' column. Please map it explicitly.")

    has_total = bool(final_map.get("total_amount") and final_map["total_amount"] in df.columns)
    has_qty_price = bool(
        final_map.get("quantity") in df.columns and final_map.get("unit_price") in df.columns
    )
    if not has_total and not has_qty_price:
        raise ValueError(
            "Dataset must contain either a 'total_amount' column or both 'quantity' and 'unit_price'."
        )

    raw_rows = int(len(df))
    work = pd.DataFrame(index=df.index)

    work["customer_id"] = df[final_map["customer_id"]].astype(str).str.strip()
    work.loc[work["customer_id"].isin(["", "nan", "None", "null", "NaN"]), "customer_id"] = np.nan

    work["invoice_date"] = pd.to_datetime(df[final_map["invoice_date"]], errors="coerce", format="mixed")

    if final_map.get("quantity") and final_map["quantity"] in df.columns:
        work["quantity"] = _parse_numeric_series(df[final_map["quantity"]]).fillna(1.0)
    else:
        work["quantity"] = 1.0

    if final_map.get("unit_price") and final_map["unit_price"] in df.columns:
        work["unit_price"] = _parse_numeric_series(df[final_map["unit_price"]]).fillna(0.0)
    else:
        work["unit_price"] = 0.0

    if has_total:
        work["total_amount"] = _parse_numeric_series(df[final_map["total_amount"]])
        if has_qty_price:
            work["total_amount"] = work["total_amount"].fillna(work["quantity"] * work["unit_price"])
        if not (final_map.get("unit_price") and final_map["unit_price"] in df.columns):
            safe_qty = work["quantity"].replace(0, 1.0)
            work["unit_price"] = (work["total_amount"] / safe_qty).fillna(0.0)
    else:
        work["total_amount"] = work["quantity"] * work["unit_price"]

    has_invoice_col = bool(final_map.get("invoice_id") and final_map["invoice_id"] in df.columns)
    if has_invoice_col:
        work["invoice_id"] = df[final_map["invoice_id"]].astype(str).str.strip()
    else:
        work["invoice_id"] = (
            "INV_"
            + work["customer_id"].fillna("UNK")
            + "_"
            + work["invoice_date"].dt.strftime("%Y%m%d").fillna("0")
        )

    auto_classified_rows = 0
    if final_map.get("product_category") and final_map["product_category"] in df.columns:
        raw_cats = df[final_map["product_category"]].fillna("").astype(str).str.strip()
        if category_rules and category_mode != "column_only":
            resolved = [classify_product_category(v, category_rules, category_mode) for v in raw_cats]
            work["product_category"] = [r[0] for r in resolved]
            auto_classified_rows = sum(1 for r in resolved if r[1])
        else:
            work["product_category"] = raw_cats.replace("", "Uncategorized")
    else:
        work["product_category"] = "Uncategorized"

    if final_map.get("country") and final_map["country"] in df.columns:
        work["country"] = (
            df[final_map["country"]].fillna("Unknown").astype(str).str.strip().replace("", "Unknown")
        )
    else:
        work["country"] = "Unknown"

    if final_map.get("customer_name") and final_map["customer_name"] in df.columns:
        work["customer_name"] = df[final_map["customer_name"]].fillna("").astype(str).str.strip()
    else:
        work["customer_name"] = ""

    if final_map.get("customer_email") and final_map["customer_email"] in df.columns:
        work["customer_email"] = df[final_map["customer_email"]].fillna("").astype(str).str.strip()
    else:
        work["customer_email"] = ""

    # Track data quality issues before cleaning
    missing_customer_ids = int(work["customer_id"].isna().sum())
    invalid_dates = int(work["invoice_date"].isna().sum())
    invalid_amounts = int(work["total_amount"].isna().sum())

    # Remove invalid rows
    clean = work.dropna(subset=["customer_id", "invoice_date", "total_amount"]).copy()

    # Detect exact duplicates
    duplicate_rows = int(
        clean.duplicated(subset=["customer_id", "invoice_id", "invoice_date", "total_amount", "product_category"]).sum()
    )
    if duplicate_rows > 0:
        clean = clean.drop_duplicates(
            subset=["customer_id", "invoice_id", "invoice_date", "total_amount", "product_category"]
        )

    # Detect returns / cancellations (negative qty/amount or cancellation invoice starting with 'C' + digits)
    is_cancel_inv = (
        clean["invoice_id"].str.strip().str.match(r"^C\d+$", case=False, na=False)
        if has_invoice_col
        else False
    )
    clean["is_return"] = (
        (clean["total_amount"] < 0)
        | (clean["quantity"] < 0)
        | is_cancel_inv
    )
    return_rows = int(clean["is_return"].sum())

    # Ensure customer_name has friendly fallback
    empty_name_mask = clean["customer_name"] == ""
    clean.loc[empty_name_mask, "customer_name"] = "Customer #" + clean.loc[empty_name_mask, "customer_id"]

    if clean.empty:
        raise ValueError("No valid transaction rows remained after data validation.")

    # Normalize timezone-naive UTC datetime
    if getattr(clean["invoice_date"].dt, "tz", None) is not None:
        clean["invoice_date"] = clean["invoice_date"].dt.tz_convert(None)

    valid_rows = int(len(clean))
    unique_customers = int(clean["customer_id"].nunique())
    date_min = clean["invoice_date"].min()
    date_max = clean["invoice_date"].max()
    span_days = int((date_max - date_min).days)

    # Compute weighted 0-100 health score
    dropped_ratio = (raw_rows - valid_rows) / max(raw_rows, 1)
    dup_ratio = duplicate_rows / max(raw_rows, 1)
    return_ratio = return_rows / max(valid_rows, 1)

    score = 100.0
    score -= min(35.0, dropped_ratio * 100.0 * 1.4)
    score -= min(15.0, dup_ratio * 100.0 * 1.2)
    if span_days < 90:
        score -= 18.0
    elif span_days < 180:
        score -= 6.0
    if unique_customers < 50:
        score -= 15.0
    health_score = round(max(10.0, min(100.0, score)), 1)

    warnings: list[dict[str, str]] = []
    if missing_customer_ids > 0:
        warnings.append({
            "code": "missing_customer_id",
            "severity": "warning",
            "en": f"{missing_customer_ids} rows had missing customer IDs and were excluded.",
            "tr": f"{missing_customer_ids} satırda müşteri ID'si eksikti ve temizlendi.",
        })
    if invalid_dates > 0:
        warnings.append({
            "code": "invalid_dates",
            "severity": "warning",
            "en": f"{invalid_dates} rows had invalid dates and were excluded.",
            "tr": f"{invalid_dates} satırda geçersiz tarih formatı vardı ve çıkarıldı.",
        })
    if duplicate_rows > 0:
        warnings.append({
            "code": "duplicates_removed",
            "severity": "info",
            "en": f"{duplicate_rows} exact duplicate records were automatically deduplicated.",
            "tr": f"{duplicate_rows} mükerrer kayıt otomatik olarak tekilleştirildi.",
        })
    if return_rows > 0:
        warnings.append({
            "code": "returns_detected",
            "severity": "info",
            "en": f"{return_rows} return/cancellation rows ({return_ratio * 100:.1f}%) detected and encoded as return-rate features.",
            "tr": f"{return_rows} iade/iptal işlemi (%{return_ratio * 100:.1f}) tespit edilip iade oranı özelliği olarak modele eklendi.",
        })
    if span_days < 120:
        warnings.append({
            "code": "short_history",
            "severity": "warning",
            "en": f"Date range is {span_days} days; 180+ days is ideal for seasonal churn accuracy.",
            "tr": f"Veri aralığı {span_days} gün; mevsimsel churn doğruluğu için 180+ gün önerilir.",
        })

    quality_report = {
        "health_score": health_score,
        "raw_rows": raw_rows,
        "valid_rows": valid_rows,
        "dropped_rows": raw_rows - valid_rows,
        "missing_customer_ids": missing_customer_ids,
        "invalid_dates": invalid_dates,
        "invalid_amounts": invalid_amounts,
        "duplicate_rows_removed": duplicate_rows,
        "return_rows_detected": return_rows,
        "return_rate_pct": round(return_ratio * 100.0, 2),
        "auto_classified_rows": auto_classified_rows,
        "category_mode_applied": category_mode,
        "unique_customers": unique_customers,
        "date_min": date_min.strftime("%Y-%m-%d"),
        "date_max": date_max.strftime("%Y-%m-%d"),
        "span_days": span_days,
        "applied_mapping": final_map,
        "warnings": warnings,
    }

    return clean, quality_report
