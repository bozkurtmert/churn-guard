from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import threading
import time
from collections import deque
from typing import Any

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import User

bearer_scheme = HTTPBearer(auto_error=False)


# ---------------------------------------------------------------------------
# Salted scrypt Password Hashing (OWASP-recommended memory-hard KDF)
# ---------------------------------------------------------------------------
def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1, dklen=32)
    return f"scrypt${base64.b64encode(salt).decode()}${base64.b64encode(dk).decode()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        parts = stored_hash.split("$")
        if len(parts) != 3 or parts[0] != "scrypt":
            return False
        salt = base64.b64decode(parts[1])
        expected = base64.b64decode(parts[2])
        actual = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1, dklen=len(expected))
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


# ---------------------------------------------------------------------------
# Standard HS256 JWT (RFC 7519) — Signed & Verified Strictly Server-Side
# ---------------------------------------------------------------------------
def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(segment: str) -> bytes:
    padding = "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(segment + padding)


def create_access_token(user: User) -> str:
    now = int(time.time())
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": str(user.id),
        "email": user.email,
        "role": user.role,
        "iat": now,
        "exp": now + settings.jwt_expire_minutes * 60,
    }
    h_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    p_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{h_b64}.{p_b64}".encode("ascii")
    sig = hmac.new(settings.jwt_secret_key.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{h_b64}.{p_b64}.{_b64url_encode(sig)}"


def decode_access_token(token: str) -> dict[str, Any]:
    try:
        parts = token.split(".")
        if len(parts) != 3:
            raise ValueError("Malformed token")
        h_b64, p_b64, s_b64 = parts
        header = json.loads(_b64url_decode(h_b64).decode("utf-8"))
        if header.get("alg") != "HS256" or header.get("typ") != "JWT":
            raise ValueError("Unsupported JWT header")
        signing_input = f"{h_b64}.{p_b64}".encode("ascii")
        expected_sig = hmac.new(
            settings.jwt_secret_key.encode("utf-8"), signing_input, hashlib.sha256
        ).digest()
        provided_sig = _b64url_decode(s_b64)
        if not hmac.compare_digest(expected_sig, provided_sig):
            raise ValueError("Invalid token signature")
        payload = json.loads(_b64url_decode(p_b64).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            raise ValueError("Token expired")
        return payload
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


# ---------------------------------------------------------------------------
# FastAPI RBAC Dependencies
# ---------------------------------------------------------------------------
def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    payload = decode_access_token(credentials.credentials)
    user_id = int(payload["sub"])
    user = db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found or deactivated.",
        )
    return user


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator privileges required for this action.",
        )
    return current_user


# ---------------------------------------------------------------------------
# Authenticated Encryption at Rest for Stored Secrets (e.g. SMTP password)
# ---------------------------------------------------------------------------
def _derive_secret_keys(salt: bytes) -> tuple[bytes, bytes]:
    master = settings.jwt_secret_key.encode("utf-8")
    enc_key = hashlib.sha256(b"churnguard-enc-v1:" + master + salt).digest()
    mac_key = hashlib.sha256(b"churnguard-mac-v1:" + master + salt).digest()
    return enc_key, mac_key


def _xor_keystream(data: bytes, enc_key: bytes, salt: bytes) -> bytes:
    out = bytearray(len(data))
    counter = 0
    pos = 0
    while pos < len(data):
        block = hashlib.sha256(enc_key + salt + counter.to_bytes(4, "big")).digest()
        chunk = data[pos : pos + len(block)]
        for i, b in enumerate(chunk):
            out[pos + i] = b ^ block[i]
        pos += len(chunk)
        counter += 1
    return bytes(out)


def encrypt_secret(plaintext: str) -> str:
    """Encrypt sensitive config secrets at rest using authenticated SHA-256 stream + HMAC."""
    if not plaintext:
        return ""
    if plaintext.startswith("enc:v1:"):
        return plaintext
    salt = secrets.token_bytes(16)
    enc_key, mac_key = _derive_secret_keys(salt)
    ct = _xor_keystream(plaintext.encode("utf-8"), enc_key, salt)
    mac = hmac.new(mac_key, salt + ct, hashlib.sha256).digest()
    return (
        f"enc:v1:{_b64url_encode(salt)}:{_b64url_encode(ct)}:{_b64url_encode(mac)}"
    )


def decrypt_secret(stored: str | None) -> str:
    """Decrypt enc:v1 secrets; preserves backwards-compatibility with legacy plaintext."""
    if not stored:
        return ""
    if not stored.startswith("enc:v1:"):
        return stored
    try:
        parts = stored.split(":", 4)
        if len(parts) != 5:
            return ""
        salt = _b64url_decode(parts[2])
        ct = _b64url_decode(parts[3])
        provided_mac = _b64url_decode(parts[4])
        enc_key, mac_key = _derive_secret_keys(salt)
        expected_mac = hmac.new(mac_key, salt + ct, hashlib.sha256).digest()
        if not hmac.compare_digest(expected_mac, provided_mac):
            return ""
        return _xor_keystream(ct, enc_key, salt).decode("utf-8")
    except Exception:
        return ""


# ---------------------------------------------------------------------------
# Thread-Safe Sliding-Window Login Rate Limiter
# ---------------------------------------------------------------------------
class LoginRateLimiter:
    def __init__(self, max_attempts: int = 10, window_seconds: int = 300) -> None:
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self._lock = threading.Lock()
        self._attempts: dict[tuple[str, str], deque[float]] = {}

    def check(self, client_ip: str, email: str) -> None:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        key = (client_ip or "unknown", (email or "").lower())
        with self._lock:
            q = self._attempts.get(key)
            if q is None:
                return
            while q and q[0] < cutoff:
                q.popleft()
            if not q:
                self._attempts.pop(key, None)
                return
            if len(q) >= self.max_attempts:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many failed sign-in attempts. Please wait a few minutes and try again.",
                )

    def record_failure(self, client_ip: str, email: str) -> None:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        key = (client_ip or "unknown", (email or "").lower())
        with self._lock:
            q = self._attempts.setdefault(key, deque())
            while q and q[0] < cutoff:
                q.popleft()
            q.append(now)

    def reset(self, client_ip: str, email: str) -> None:
        key = (client_ip or "unknown", (email or "").lower())
        with self._lock:
            self._attempts.pop(key, None)


login_rate_limiter = LoginRateLimiter()
