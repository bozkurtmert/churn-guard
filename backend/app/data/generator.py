from __future__ import annotations

from datetime import datetime, timedelta
from pathlib import Path

import numpy as np
import pandas as pd

CATEGORIES = [
    ("Electronics & Audio", 145.0, 75.0),
    ("Home & Living", 68.0, 35.0),
    ("Apparel & Footwear", 82.0, 40.0),
    ("Beauty & Personal Care", 42.0, 18.0),
    ("Office & Productivity", 95.0, 48.0),
    ("Sports & Outdoor", 110.0, 55.0),
    ("Accessories & Gifts", 38.0, 20.0),
    ("Gourmet & Coffee", 34.0, 14.0),
]

COUNTRIES = [
    ("United Kingdom", 0.36),
    ("Turkey", 0.24),
    ("Germany", 0.16),
    ("Netherlands", 0.10),
    ("France", 0.08),
    ("United States", 0.06),
]

FIRST_NAMES = [
    "Oliver", "Emma", "Mert", "Zeynep", "Liam", "Sophia", "Elif", "Can",
    "Noah", "Mia", "Kerem", "Deniz", "Lucas", "Hannah", "Emre", "Selin",
    "Ethan", "Chloe", "Burak", "Defne", "Lukas", "Clara", "Arda", "Ece",
    "James", "Amelia", "Kaan", "Irem", "Max", "Nora", "Onur", "Melis",
]

LAST_NAMES = [
    "Smith", "Kaya", "Yilmaz", "Taylor", "Demir", "Brown", "Sahin", "Wilson",
    "Celik", "Davies", "Aydin", "Evans", "Arslan", "Weber", "Meyer", "Koc",
    "Ozturk", "Clark", "Bozkurt", "Walker", "Yildiz", "Hall", "Acar", "Green",
]


def generate_realistic_retail_dataset(
    n_customers: int = 720,
    seed: int = 42,
    end_date: datetime | None = None,
) -> pd.DataFrame:
    """
    Generate a statistically authentic Online-Retail-II-schema e-commerce dataset
    with genuine temporal decay signals, Q4 seasonality, returns, and multi-tier personas.
    """
    rng = np.random.default_rng(seed)
    end_dt = end_date or datetime(2026, 11, 25)
    start_dt = end_dt - timedelta(days=450)  # ~15 months of history

    country_names = [c[0] for c in COUNTRIES]
    country_probs = [c[1] for c in COUNTRIES]

    # Personas with distinct purchase cadence, spend level, return propensity, and churn hazard
    personas = [
        # (name, share, avg_interval_days, spend_mult, return_prob, churn_prob)
        ("vip_loyal", 0.14, 16, 2.3, 0.03, 0.10),
        ("steady_regular", 0.28, 28, 1.15, 0.05, 0.22),
        ("at_risk_fading", 0.22, 24, 1.45, 0.11, 0.72),
        ("high_return_troubled", 0.10, 32, 1.0, 0.26, 0.80),
        ("occasional_low_clv", 0.26, 52, 0.65, 0.07, 0.64),
    ]
    persona_probs = [p[1] for p in personas]

    rows: list[dict] = []
    invoice_counter = 536365  # Classic Online Retail II invoice numbering feel

    for i in range(n_customers):
        cust_id = f"C{10001 + i}"
        fname = FIRST_NAMES[int(rng.integers(0, len(FIRST_NAMES)))]
        lname = LAST_NAMES[int(rng.integers(0, len(LAST_NAMES)))]
        full_name = f"{fname} {lname}"
        email = f"{fname.lower()}.{lname.lower()}{100 + i % 899}@example.com"
        country = str(rng.choice(country_names, p=country_probs))

        p_idx = int(rng.choice(len(personas), p=persona_probs))
        _, _, base_interval, spend_mult, ret_prob, churn_prob = personas[p_idx]

        # Primary + secondary category preference
        primary_cat_idx = int(rng.integers(0, len(CATEGORIES)))
        # Acquire customers continuously across the 15-month history
        acq_offset = int(rng.integers(0, 415))
        current_dt = start_dt + timedelta(days=acq_offset)

        # Determine if & when customer disengages (creates genuine pre-churn slowdown signal!)
        will_disengage = rng.random() < churn_prob
        disengage_dt = None
        if will_disengage:
            # Disengage somewhere between 45 and 170 days before end_dt (or after at least 30 days tenure)
            min_active = current_dt + timedelta(days=25)
            max_stop = end_dt - timedelta(days=35)
            if min_active < max_stop:
                stop_span = max(1, (max_stop - min_active).days)
                disengage_dt = min_active + timedelta(days=int(rng.integers(0, stop_span)))

        order_num = 0
        while current_dt <= end_dt:
            # Slow down spending & frequency as disengagement approaches (true behavioral signal)
            decay_factor = 1.0
            if disengage_dt is not None:
                days_to_stop = (disengage_dt - current_dt).days
                if days_to_stop <= 0:
                    # Small chance of a single stray return/order after stopping
                    if rng.random() > 0.04:
                        break
                elif days_to_stop < 75:
                    decay_factor = 0.58 + 0.42 * (days_to_stop / 75.0)

            invoice_counter += 1
            inv_id = f"INV-{invoice_counter}"

            # 1-3 line items per invoice
            n_items = int(rng.choice([1, 2, 3], p=[0.55, 0.32, 0.13]))
            for _ in range(n_items):
                if rng.random() < 0.65:
                    cat_name, mean_p, std_p = CATEGORIES[primary_cat_idx]
                else:
                    cat_name, mean_p, std_p = CATEGORIES[int(rng.integers(0, len(CATEGORIES)))]

                qty = int(rng.choice([1, 2, 3, 4], p=[0.58, 0.25, 0.11, 0.06]))
                unit_price = max(
                    6.5,
                    float(rng.normal(mean_p * spend_mult * decay_factor, std_p * 0.45)),
                )
                # Q4 seasonality boost (Nov/Dec)
                if current_dt.month in (11, 12):
                    unit_price *= 1.12
                unit_price = round(unit_price, 2)
                total_amount = round(qty * unit_price, 2)

                rows.append({
                    "InvoiceNo": inv_id,
                    "CustomerID": cust_id,
                    "CustomerName": full_name,
                    "CustomerEmail": email,
                    "InvoiceDate": current_dt.strftime("%Y-%m-%d %H:%M:%S"),
                    "ProductCategory": cat_name,
                    "Quantity": qty,
                    "UnitPrice": unit_price,
                    "TotalAmount": total_amount,
                    "Country": country,
                })

                # Occasional return/cancellation invoice a few days later
                effective_ret_prob = ret_prob * (1.5 if decay_factor < 0.85 else 1.0)
                if rng.random() < effective_ret_prob:
                    ret_dt = current_dt + timedelta(days=int(rng.integers(2, 12)))
                    if ret_dt <= end_dt:
                        rows.append({
                            "InvoiceNo": f"C{invoice_counter}",
                            "CustomerID": cust_id,
                            "CustomerName": full_name,
                            "CustomerEmail": email,
                            "InvoiceDate": ret_dt.strftime("%Y-%m-%d %H:%M:%S"),
                            "ProductCategory": cat_name,
                            "Quantity": -qty,
                            "UnitPrice": unit_price,
                            "TotalAmount": -total_amount,
                            "Country": country,
                        })

            order_num += 1
            # Next order gap widens when customer is decaying
            gap_mult = 1.65 if decay_factor < 0.85 else 1.0
            next_gap = max(3, int(rng.exponential(base_interval * gap_mult)))
            current_dt = current_dt + timedelta(days=next_gap)
            if order_num > 48:
                break

    df = pd.DataFrame(rows)
    df = df.sort_values("InvoiceDate").reset_index(drop=True)
    return df


def export_sample_formats(output_dir: Path) -> dict[str, str]:
    """Export multi-format sample files (Excel, CSV, Turkish CSV, JSON, Parquet) for easy testing."""
    output_dir.mkdir(parents=True, exist_ok=True)
    df = generate_realistic_retail_dataset(n_customers=320, seed=108)

    paths: dict[str, str] = {}

    csv_path = output_dir / "ecommerce_transactions.csv"
    df.to_csv(csv_path, index=False)
    paths["csv"] = str(csv_path)

    # Turkish ERP-style semicolon CSV with Turkish column headers
    tr_df = df.head(4000).rename(columns={
        "InvoiceNo": "FaturaNo",
        "CustomerID": "MusteriID",
        "CustomerName": "MusteriAdi",
        "CustomerEmail": "Eposta",
        "InvoiceDate": "SiparisTarihi",
        "ProductCategory": "Kategori",
        "Quantity": "Adet",
        "UnitPrice": "BirimFiyat",
        "TotalAmount": "ToplamTutar",
        "Country": "Ulke",
    })
    tr_csv_path = output_dir / "turkish_erp_export_semicolon.csv"
    tr_df.to_csv(tr_csv_path, index=False, sep=";")
    paths["turkish_csv"] = str(tr_csv_path)

    xlsx_path = output_dir / "ecommerce_transactions.xlsx"
    df.head(5000).to_excel(xlsx_path, index=False, engine="openpyxl")
    paths["excel"] = str(xlsx_path)

    json_path = output_dir / "ecommerce_transactions.json"
    df.head(3000).to_json(json_path, orient="records", indent=2)
    paths["json"] = str(json_path)

    parquet_path = output_dir / "ecommerce_transactions.parquet"
    df.to_parquet(parquet_path, index=False, engine="pyarrow")
    paths["parquet"] = str(parquet_path)

    return paths
