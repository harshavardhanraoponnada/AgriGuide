from dataclasses import dataclass
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from app.config.settings import get_settings

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass
class AuthenticatedPrincipal:
    uid: str
    email: str
    role: str


def _is_admin_email(email: str) -> bool:
    settings = get_settings()
    raw = getattr(settings, "admin_emails", "") or ""
    allowed = {entry.strip().lower() for entry in raw.split(",") if entry.strip()}
    return email.strip().lower() in allowed


def require_auth(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> AuthenticatedPrincipal:
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unauthorized: Missing authentication token.",
        )

    settings = get_settings()
    secret = getattr(settings, "jwt_secret_key", "")
    if not secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication signing key is not configured on this server.",
        )

    try:
        payload = jwt.decode(credentials.credentials, secret, algorithms=["HS256"])
        uid = str(payload.get("sub") or "")
        email = str(payload.get("email") or "")
        if not uid:
            raise ValueError("Missing subject claim")
        role = "admin" if (payload.get("role") == "admin" or _is_admin_email(email)) else "farmer"
        return AuthenticatedPrincipal(uid=uid, email=email, role=role)
    except (JWTError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unauthorized: Invalid or expired token.",
        ) from exc


def require_admin(
    principal: AuthenticatedPrincipal = Depends(require_auth),
) -> AuthenticatedPrincipal:
    if principal.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Administrator role required.",
        )
    return principal
