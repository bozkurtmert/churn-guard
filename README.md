<div align="center">

# ChurnGuard

### AI-Powered Customer Churn & Revenue Decision Intelligence

[![Python](https://img.shields.io/badge/Python-3.12+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-6366F1?style=for-the-badge)](./LICENSE)

<p>
  <strong>Zero-Leakage ML</strong> &nbsp;·&nbsp;
  <strong>Explainable AI</strong> &nbsp;·&nbsp;
  <strong>What-If ROI Simulator</strong> &nbsp;·&nbsp;
  <strong>10 Languages &amp; Full RTL</strong> &nbsp;·&nbsp;
  <strong>Enterprise RBAC</strong>
</p>

<br />

<video src="./churnguard_promo.mp4" controls autoplay muted loop playsinline width="100%"></video>

<p>
  <sub>
    Full HD Promo Videos (with audio):
    <a href="./churnguard_promo.mp4">Desktop 16:9 (1080p)</a> &nbsp;·&nbsp;
    <a href="./churnguard_promo_mobile.mp4">Mobile 9:16 (1080×1920)</a>
  </sub>
</p>

</div>

---

**ChurnGuard** is an end-to-end **Customer Churn Prediction, CLV Prioritization, Retention ROI Simulation, MLOps Monitoring, and Corporate SMTP Reporting** platform built for e-commerce and CRM teams.

Instead of stopping at a static ML notebook or a one-off CSV script, ChurnGuard combines **Machine Learning Engineering**, **Management Decision Support (ROI, CLV × Risk Matrix, Cohort Retention)**, and **Production Full-Stack Architecture** into one cohesive application.

## Interface Highlights

| Executive Overview (Light Theme) | Retention & Profitability ROI Simulator (Dark Theme) |
| :---: | :---: |
| ![Executive Overview](./assets/overview-light.png) | ![Retention ROI Simulator](./assets/simulator-dark.png) |

---

## Key Capabilities

### 1. Executive Decision Support Dashboard (10 Languages · Adaptive Themes)
- **Financial Exposure KPIs:** Revenue at Risk (12M), High-Risk Customers, Priority VIP Rescue Count, Model ROC-AUC, and Data Health Score.
- **CLV × Churn Risk 2×2 Strategy Matrix:** Segments accounts into *Priority VIP Rescue*, *Automated Win-Back*, *Loyalty Perks*, and *Organic Nurture* so retention budgets protect high-margin customers first.
- **Monthly Cohort Retention Heatmap:** Tracks month-over-month repeat purchase retention across acquisition cohorts.
- **Global Localization & Adaptive UI:** Full Light/Dark themes and native localization across **10 languages** (`EN`, `TR`, `DE`, `FR`, `ES`, `IT`, `RU`, `AR` with full RTL, `ZH`, `JA`) and **9 currencies**.

### 2. Explainable Machine Learning & MLOps Hub
- **Zero-Leakage Temporal Split:** Computes behavioral RFM and trend features strictly prior to a historical cutoff date and predicts future churn inside the forward observation window.
- **Automated Model Benchmarking:** Trains and compares **Logistic Regression**, **Random Forest**, and **Gradient Boosting (HistGB)** using Stratified Cross-Validation + holdout ROC-AUC, PR-AUC, F1, Precision, Recall, and Brier Loss, automatically promoting the winning model.
- **Per-Customer Risk Drivers (*"Why is this customer at risk?"*):** Exact baseline-ablation probability impact translated into clear business language.
- **Data Drift Monitoring (PSI):** Calculates Population Stability Index between training and live distributions to surface behavioral shift early.
- **Real-Time Scoring API:** Live `POST /api/v1/ml/predict` endpoint + interactive Swagger UI for ERP/CRM integration.

### 3. Universal Enterprise Data Ingestion
ChurnGuard natively ingests customer transaction data from:

| Source / Format | Details |
| :--- | :--- |
| **Excel (`.xlsx`, `.xls`)** | Standard ERP/CRM business exports |
| **CSV / TSV (`.csv`, `.tsv`)** | Auto-detects delimiters (`,` and `;`), encodings (`UTF-8`, `cp1254`, `Latin-1`), and currency formats (`$1,250.50`, `1.250,50 TL`) |
| **JSON / JSONL** | Flat arrays, nested API payloads, and event logs |
| **Apache Parquet (`.parquet`)** | Data warehouse & lakehouse exports |
| **SQL Database Connector** | Read-only `SELECT` imports from PostgreSQL, MySQL, or SQLite |
| **Live REST Webhook** | Real-time order ingestion via `POST /api/v1/data/ingest` |

Includes an automatic **Smart Column Mapper** (recognizing English and Turkish headers such as `CustomerID`/`MusteriID`, `InvoiceDate`/`SiparisTarihi`, `TotalAmount`/`ToplamTutar`) and a **0–100 Data Health Scorecard**.

### 4. What-If Retention ROI Simulator & Action Center
- **Interactive Economics Simulator:** Tune risk threshold, incentive discount %, expected win-back rate, minimum annual CLV, and fixed operational costs to forecast **Net Revenue Lift**, **Projected ROI %**, and **Break-Even Save Rate** before committing budget.
- **Campaign Tracker:** Convert simulations into tracked retention waves (`draft` → `active` → `completed`).
- **One-Click CRM Export:** Download filtered high-risk target lists directly as **Excel (`.xlsx`)** or **CSV**.

### 5. Corporate Email Executive Reporting (SMTP)
- Configure **Google Workspace / Gmail**, **Microsoft 365 / Outlook**, or any corporate SMTP server once as an Admin — securely shared across analysts without exposing credentials.
- Generates responsive **HTML Executive Churn Digests** and **Urgent VIP High-Risk Alerts** with **Live HTML Preview**, **Dry-Run Simulation**, and a **Delivery Audit Log**.

### 6. Enterprise Security & RBAC
- **Server-Side Authentication:** Salted `scrypt` password hashing, HS256 signed JWT bearer tokens, constant-time signature verification (`hmac.compare_digest`), and zero client-side credentials.
- **Role-Based Access Control:**
  - **Admin:** Full control over SMTP credentials, organization RFM/quadrant labels, data ingestion, SQL imports, ML model retraining, and user provisioning.
  - **Employee (Analyst):** Access to dashboards, customer risk intelligence, CRM exports, ROI simulations, shared report dispatching, and personal language/theme preferences (`403 Forbidden` on admin routes).
- **Configurable Demo Mode (`DEMO_MODE=true`):** Enables one-click role switching for portfolio evaluation; set `DEMO_MODE=false` in production.

---

## Architecture

```mermaid
flowchart TB
    UI["React 19 + TypeScript + Tailwind 4 UI\nOverview · Risk Center · ROI Simulator · Data/MLOps · Reports"]
    API["FastAPI Backend\nJWT Auth · RBAC · Swagger OpenAPI"]
    ING["Multi-Format Ingestion + QA\nXLSX · CSV · JSON · Parquet · SQL · Webhook"]
    ML["Temporal-Split ML Engine\nLR · RF · HistGB · Drift PSI · Explainability"]
    REP["Retention Economics & SMTP\nROI Simulator · Campaigns · HTML Digests"]
    DB[("SQLAlchemy ORM\nSQLite / PostgreSQL")]

    UI <-->|"REST API (JSON / Multipart / XLSX)"| API
    API --> ING
    ING --> ML
    ML --> REP
    API <--> DB
    ING --> DB
    ML --> DB
    REP --> DB
```

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript 5.7, Vite 6, Tailwind CSS 4, Recharts, Lucide Icons |
| **Backend** | Python 3.12+, FastAPI, Uvicorn, SQLAlchemy 2, Pydantic v2 |
| **ML & Data** | scikit-learn, pandas, NumPy, SciPy, PyArrow, OpenPyXL, Joblib |
| **DevOps & QA** | Docker Compose, Nginx, Pytest, HTTPX |

---

## Quick Start

### Option A — Local Development

**1. Backend (Python 3.12+)**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
*On first startup, ChurnGuard automatically seeds a 15-month e-commerce benchmark dataset, trains & benchmarks all 3 ML models, and scores all customers.*

**2. Frontend (Node.js 20+)**
```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173** for the web dashboard and **http://127.0.0.1:8000/docs** for interactive Swagger API documentation.

Or launch both together after installing dependencies:
```bash
chmod +x start.sh
./start.sh
```

### Option B — Docker Compose
```bash
docker compose up --build
```
- **Web App:** `http://localhost:3000`
- **API Docs:** `http://localhost:8000/docs`

---

## Sample Multi-Format Datasets Included

The [`sample_data/`](./sample_data) directory includes ready-to-upload files to test ingestion and the Smart Column Mapper immediately:
- `ecommerce_transactions.xlsx` — Excel workbook
- `ecommerce_transactions.csv` — Standard comma-delimited CSV
- `turkish_erp_export_semicolon.csv` — Turkish headers with `;` delimiter
- `ecommerce_transactions.json` — JSON records
- `ecommerce_transactions.parquet` — Apache Parquet

---

## Running Tests

```bash
cd backend
.venv/bin/pytest tests/ -v
```

---

## License

MIT License — see [LICENSE](./LICENSE).
