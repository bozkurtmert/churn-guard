import base64
import json
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

import app.config as config_mod
import app.core.pipeline_service as pipeline_mod
import app.database as database_mod
import app.main as main_mod


def test_rbac_and_full_api_workflow(tmp_path: Path, monkeypatch):
    test_db_path = tmp_path / "test_churnguard.db"
    test_model_dir = tmp_path / "models"
    test_model_dir.mkdir(parents=True, exist_ok=True)

    test_engine = create_engine(
        f"sqlite:///{test_db_path}",
        connect_args={"check_same_thread": False},
        future=True,
    )
    TestSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine, future=True)

    monkeypatch.setattr(database_mod, "engine", test_engine)
    monkeypatch.setattr(database_mod, "SessionLocal", TestSessionLocal)
    monkeypatch.setattr(main_mod, "engine", test_engine)
    monkeypatch.setattr(main_mod, "SessionLocal", TestSessionLocal)
    monkeypatch.setattr(config_mod.settings, "model_dir", str(test_model_dir))
    monkeypatch.setattr(pipeline_mod.settings, "model_dir", str(test_model_dir))

    with TestClient(main_mod.app) as client:
        # 1. Public health check
        r = client.get("/api/health")
        assert r.status_code == 200
        assert r.json()["status"] == "ok"
        assert r.headers.get("x-content-type-options") == "nosniff"
        assert r.headers.get("x-frame-options") == "DENY"

        # 2. Unauthenticated requests must be rejected (401)
        assert client.get("/api/v1/dashboard/overview").status_code == 401
        assert client.get("/api/v1/workspace/settings").status_code == 401
        assert client.get("/api/v1/reports/smtp-config").status_code == 401

        # 3. Tampered / forged JWT and alg=none JWT must be rejected (401)
        bad_headers = {"Authorization": "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIiwicm9sZSI6ImFkbWluIn0.fakesig"}
        assert client.get("/api/v1/auth/me", headers=bad_headers).status_code == 401

        alg_none_hdr = base64.urlsafe_b64encode(json.dumps({"alg": "none", "typ": "JWT"}).encode()).rstrip(b"=").decode()
        alg_none_pay = base64.urlsafe_b64encode(json.dumps({"sub": "1", "role": "admin", "exp": 9999999999}).encode()).rstrip(b"=").decode()
        assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {alg_none_hdr}.{alg_none_pay}."}).status_code == 401

        # 4. Fresh install reports needs_initial_setup=True
        cfg = client.get("/api/v1/auth/config").json()
        assert cfg["needs_initial_setup"] is True

        # 5. First-run Admin bootstrap succeeds once and permanently locks (403) thereafter
        r = client.post(
            "/api/v1/auth/bootstrap-admin",
            json={
                "full_name": "Test Admin",
                "email": "boss@company.com",
                "password": "AdminPassword!2026",
                "default_language": "tr",
            },
        )
        assert r.status_code == 201
        admin_headers = {"Authorization": f"Bearer {r.json()['access_token']}"}

        # Second bootstrap attempt MUST be rejected (403 Forbidden)
        r_dup = client.post(
            "/api/v1/auth/bootstrap-admin",
            json={
                "full_name": "Attacker",
                "email": "evil@company.com",
                "password": "EvilPassword!2026",
                "default_language": "en",
            },
        )
        assert r_dup.status_code == 403

        # Auth config now reflects Turkish company default language
        cfg_after = client.get("/api/v1/auth/config").json()
        assert cfg_after["needs_initial_setup"] is False
        assert cfg_after["default_language"] == "tr"

        # 6. Wrong password must fail (401)
        assert (
            client.post(
                "/api/v1/auth/login",
                json={"email": "boss@company.com", "password": "wrong-password"},
            ).status_code
            == 401
        )

        # 7. Admin creates an Employee account; Employee logs in with real scrypt password
        r = client.post(
            "/api/v1/auth/users",
            headers=admin_headers,
            json={
                "email": "crm@company.com",
                "full_name": "CRM Specialist",
                "password": "EmployeePassword!2026",
                "role": "analyst",
            },
        )
        assert r.status_code == 201

        r = client.post(
            "/api/v1/auth/login",
            json={"email": "crm@company.com", "password": "EmployeePassword!2026"},
        )
        assert r.status_code == 200
        analyst_headers = {"Authorization": f"Bearer {r.json()['access_token']}"}

        # Analyst CAN view overview, customers, export, send reports
        r = client.get("/api/v1/dashboard/overview", headers=analyst_headers)
        assert r.status_code == 200
        ov = r.json()
        assert ov["kpis"]["total_customers"] > 100

        # Verify threshold consistency: vip_rescue + automated_winback == high_risk_count
        summary_map = {s["quadrant"]: s["count"] for s in ov["priority_matrix"]["summary"]}
        assert summary_map["vip_rescue"] + summary_map["automated_winback"] == ov["kpis"]["high_risk_count"]
        assert "high_risk_threshold_pct" in ov["priority_matrix"]
        assert "clv_cutoff" in ov["priority_matrix"]

        # Verify min_prob / max_prob filtering on /api/v1/customers
        r_range = client.get("/api/v1/customers?min_prob=0.6&max_prob=0.8&page_size=50", headers=analyst_headers)
        assert r_range.status_code == 200
        for item in r_range.json()["items"]:
            assert 0.6 <= item["churn_probability"] < 0.8

        # Verify self-service password change
        r_bad_pw = client.post(
            "/api/v1/auth/me/password",
            headers=analyst_headers,
            json={"current_password": "wrong", "new_password": "NewEmployeePassword!2026"},
        )
        assert r_bad_pw.status_code == 400
        r_good_pw = client.post(
            "/api/v1/auth/me/password",
            headers=analyst_headers,
            json={"current_password": "EmployeePassword!2026", "new_password": "NewEmployeePassword!2026"},
        )
        assert r_good_pw.status_code == 200
        assert (
            client.post("/api/v1/auth/login", json={"email": "crm@company.com", "password": "EmployeePassword!2026"}).status_code
            == 401
        )
        assert (
            client.post("/api/v1/auth/login", json={"email": "crm@company.com", "password": "NewEmployeePassword!2026"}).status_code
            == 200
        )

        r = client.get("/api/v1/customers/export?format=xlsx", headers=analyst_headers)
        assert r.status_code == 200
        assert "spreadsheetml" in r.headers["content-type"]

        r = client.get("/api/v1/reports/smtp-config", headers=analyst_headers)
        assert r.status_code == 200
        assert r.json()["can_edit_smtp"] is False
        assert r.json()["username"] == ""

        # Analyst CANNOT perform Admin actions (403 Forbidden)
        assert (
            client.put(
                "/api/v1/workspace/settings",
                headers=analyst_headers,
                json={"company_name": "Hacked", "default_language": "en", "currency": "USD"},
            ).status_code
            == 403
        )
        assert (
            client.put(
                "/api/v1/reports/smtp-config",
                headers=analyst_headers,
                json={"smtp_host": "evil.com", "smtp_port": 587, "username": "x"},
            ).status_code
            == 403
        )
        assert (
            client.post("/api/v1/ml/train", headers=analyst_headers, json={"churn_window_days": 60}).status_code
            == 403
        )
        assert client.get("/api/v1/auth/users", headers=analyst_headers).status_code == 403

        # 8. Admin CAN update org-wide settings & toggle Demo Mode
        r = client.put(
            "/api/v1/workspace/settings",
            headers=admin_headers,
            json={
                "company_name": "Bozkurt Retail",
                "default_language": "tr",
                "currency": "TRY",
                "setup_completed": True,
                "segment_labels": {"Champions": "Platin Müşteriler"},
            },
        )
        assert r.status_code == 200
        assert r.json()["segment_labels"]["Champions"] == "Platin Müşteriler"

        assert (
            client.patch(
                "/api/v1/workspace/demo-mode",
                headers=admin_headers,
                json={"demo_mode_enabled": False},
            ).status_code
            == 200
        )
        assert client.post("/api/v1/auth/demo-login", json={"role": "admin"}).status_code == 403

        # 9. Customer detail groups multi-line orders so recent_transactions count matches frequency
        custs = client.get("/api/v1/customers?page_size=20", headers=analyst_headers).json()["items"]
        target_cust = next((c for c in custs if c["frequency"] >= 1), custs[0])
        detail = client.get(f"/api/v1/customers/{target_cust['customer_id']}", headers=analyst_headers).json()
        assert len(detail["recent_transactions"]) <= max(target_cust["frequency"], 1) * 2
        if detail["recent_transactions"]:
            assert "line_item_count" in detail["recent_transactions"][0]

        # 10. Turkish CSV export returns localized Turkish headers
        r_csv = client.get("/api/v1/customers/export?format=csv&lang=tr", headers=analyst_headers)
        assert r_csv.status_code == 200
        first_line = r_csv.content.decode("utf-8-sig").splitlines()[0]
        assert "Müşteri No" in first_line and "Kayıp Olasılığı (%)" in first_line

        # 11. Short (<8 chars) password is rejected with 422
        assert (
            client.post(
                "/api/v1/auth/users",
                headers=admin_headers,
                json={"email": "short@company.com", "full_name": "Short Pw", "password": "123", "role": "analyst"},
            ).status_code
            == 422
        )

        # 12. SMTP secret encryption round-trip + plaintext backwards compatibility
        from app.core.security import decrypt_secret, encrypt_secret, login_rate_limiter

        enc = encrypt_secret("SuperSecretAppPass!23")
        assert enc.startswith("enc:v1:")
        assert decrypt_secret(enc) == "SuperSecretAppPass!23"
        assert decrypt_secret("legacy-plain") == "legacy-plain"

        # 13. Login rate limiter triggers 429 after repeated failures
        login_rate_limiter.reset("testclient", "ratelimit@company.com")
        for _ in range(10):
            resp = client.post("/api/v1/auth/login", json={"email": "ratelimit@company.com", "password": "bad"})
            assert resp.status_code == 401
        resp_429 = client.post("/api/v1/auth/login", json={"email": "ratelimit@company.com", "password": "bad"})
        assert resp_429.status_code == 429

    test_engine.dispose()
