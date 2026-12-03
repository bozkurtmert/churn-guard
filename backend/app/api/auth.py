from __future__ import annotations

import re

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import asc
from sqlalchemy.orm import Session

from app.config import settings
from app.core.pipeline_service import get_or_create_workspace_config
from app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    login_rate_limiter,
    require_admin,
    verify_password,
)
from app.database import get_db
from app.models import User
from app.schemas import ChangePasswordRequest

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

router = APIRouter(prefix="/api/v1/auth", tags=["Authentication & RBAC"])


LANG_PATTERN = "^(en|tr|de|ru|ar|zh|ja|es|fr|it)$"


class BootstrapAdminRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=160)
    email: str = Field(..., min_length=5, max_length=200)
    password: str = Field(..., min_length=8, max_length=128)
    default_language: str = Field(default="tr", pattern=LANG_PATTERN)


class LoginRequest(BaseModel):
    email: str
    password: str


class DemoLoginRequest(BaseModel):
    role: str = Field(..., pattern="^(admin|analyst)$")


class CreateUserRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=200)
    full_name: str = Field(..., min_length=2, max_length=160)
    password: str = Field(..., min_length=8, max_length=128)
    role: str = Field(default="analyst", pattern="^(admin|analyst)$")


class UpdateUserRoleRequest(BaseModel):
    role: str | None = Field(default=None, pattern="^(admin|analyst)$")
    is_active: bool | None = None


class UserPreferenceUpdate(BaseModel):
    preferred_language: str = Field(..., pattern=LANG_PATTERN)


def _serialize_user(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "preferred_language": user.preferred_language,
        "is_active": user.is_active,
        "created_at": user.created_at.isoformat() if user.created_at else None,
    }


@router.get("/config")
def get_auth_public_config(db: Session = Depends(get_db)):
    """Public auth metadata (never exposes secrets or credentials)."""
    ws = get_or_create_workspace_config(db)
    has_admin = db.query(User).filter(User.role == "admin", User.is_active.is_(True)).first() is not None
    needs_setup = not has_admin
    effective_demo = bool(settings.demo_mode and ws.demo_mode_enabled and has_admin)
    return {
        "needs_initial_setup": needs_setup,
        "demo_mode": effective_demo,
        "default_language": ws.default_language or "en",
        "company_name": ws.company_name or "ChurnGuard",
        "roles": ["admin", "analyst"],
    }


@router.post("/bootstrap-admin", status_code=201)
def bootstrap_first_admin(req: BootstrapAdminRequest, db: Session = Depends(get_db)):
    """
    One-time first-run Admin account creation.
    Permanently locks itself (403 Forbidden) as soon as an Admin account exists.
    """
    existing_admin = db.query(User).filter(User.role == "admin").first()
    if existing_admin is not None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Initial administrator account has already been set up.",
        )

    email = req.email.strip().lower()
    if not EMAIL_REGEX.match(email):
        raise HTTPException(status_code=400, detail="Valid email address required.")
    if not req.password.strip():
        raise HTTPException(status_code=400, detail="Password cannot be blank.")

    admin = User(
        email=email,
        full_name=req.full_name.strip(),
        role="admin",
        password_hash=hash_password(req.password),
        preferred_language=req.default_language,
        is_active=True,
    )
    db.add(admin)

    ws = get_or_create_workspace_config(db)
    ws.default_language = req.default_language
    db.commit()
    db.refresh(admin)

    token = create_access_token(admin)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": _serialize_user(admin),
    }


@router.post("/login")
def login(req: LoginRequest, request: Request, db: Session = Depends(get_db)):
    email = req.email.strip().lower()
    client_ip = request.client.host if request.client else "unknown"
    login_rate_limiter.check(client_ip, email)
    user = db.query(User).filter(User.email == email).first()
    if user is None or not user.is_active or not verify_password(req.password, user.password_hash):
        login_rate_limiter.record_failure(client_ip, email)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    login_rate_limiter.reset(client_ip, email)
    token = create_access_token(user)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": _serialize_user(user),
    }


@router.post("/demo-login")
def demo_login(req: DemoLoginRequest, db: Session = Depends(get_db)):
    """
    Server-controlled quick demo login for portfolio evaluation.
    Disabled whenever DEMO_MODE=false or Admin turns off Demo Mode in Settings/Banner.
    """
    ws = get_or_create_workspace_config(db)
    if not (settings.demo_mode and ws.demo_mode_enabled):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Demo login mode is currently disabled.",
        )

    if req.role == "admin":
        user = (
            db.query(User)
            .filter(User.role == "admin", User.is_active.is_(True))
            .order_by(asc(User.id))
            .first()
        )
    else:
        user = (
            db.query(User)
            .filter(User.role == "analyst", User.is_active.is_(True))
            .order_by(asc(User.id))
            .first()
        )
        if user is None:
            # Lazily provision a demo analyst account when Demo Mode is active
            import secrets

            user = User(
                email="analyst@demo.local",
                full_name="Demo CRM Uzmanı",
                role="analyst",
                password_hash=hash_password(secrets.token_urlsafe(24)),
                is_active=True,
            )
            db.add(user)
            db.commit()
            db.refresh(user)

    if user is None:
        raise HTTPException(status_code=404, detail="Please complete initial admin setup first.")
    token = create_access_token(user)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": _serialize_user(user),
    }


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user)):
    return _serialize_user(current_user)


@router.patch("/me/preferences")
def update_my_preferences(
    req: UserPreferenceUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    current_user.preferred_language = req.preferred_language
    db.commit()
    db.refresh(current_user)
    return _serialize_user(current_user)


@router.post("/me/password")
def change_my_password(
    req: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not req.new_password.strip():
        raise HTTPException(status_code=400, detail="New password cannot be blank.")
    if not verify_password(req.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    current_user.password_hash = hash_password(req.new_password)
    db.commit()
    return {"updated": True}


# ---------------------------------------------------------------------------
# Admin-Only User & Role Management
# ---------------------------------------------------------------------------
@router.get("/users")
def list_users(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = db.query(User).order_by(asc(User.id)).all()
    return [_serialize_user(u) for u in rows]


@router.post("/users", status_code=201)
def create_user(
    req: CreateUserRequest,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    email = req.email.strip().lower()
    if not EMAIL_REGEX.match(email):
        raise HTTPException(status_code=400, detail="Valid email address required.")
    if not req.password.strip():
        raise HTTPException(status_code=400, detail="Password cannot be blank.")
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="A user with this email already exists.")

    user = User(
        email=email,
        full_name=req.full_name.strip(),
        role=req.role,
        password_hash=hash_password(req.password),
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return _serialize_user(user)


@router.patch("/users/{user_id}")
def update_user(
    user_id: int,
    req: UpdateUserRoleRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise HTTPException(status_code=404, detail="User not found.")
    if user.id == admin.id and (req.role == "analyst" or req.is_active is False):
        raise HTTPException(status_code=400, detail="You cannot demote or deactivate your own admin account.")
    if user.role == "admin" and (req.role == "analyst" or req.is_active is False):
        active_admins = db.query(User).filter(User.role == "admin", User.is_active.is_(True)).count()
        if active_admins <= 1:
            raise HTTPException(status_code=400, detail="At least one active administrator must remain.")
    if req.role is not None:
        user.role = req.role
    if req.is_active is not None:
        user.is_active = req.is_active
    db.commit()
    db.refresh(user)
    return _serialize_user(user)


@router.delete("/users/{user_id}")
def delete_user(
    user_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise HTTPException(status_code=404, detail="User not found.")
    if user.id == admin.id:
        raise HTTPException(status_code=400, detail="You cannot delete your own active admin account.")
    if user.role == "admin" and user.is_active:
        active_admins = db.query(User).filter(User.role == "admin", User.is_active.is_(True)).count()
        if active_admins <= 1:
            raise HTTPException(status_code=400, detail="At least one active administrator must remain.")
    db.delete(user)
    db.commit()
    return {"deleted": True, "id": user_id}
