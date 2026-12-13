import os
from datetime import date, datetime, timedelta, timezone
from typing import Optional

from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException, Security, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import bcrypt
from jose import JWTError, jwt
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session

import models
from database import get_db

load_dotenv()

MIN_PASSWORD_LENGTH = 8
# Cambiarla al modificar las Políticas del front (src/data/policies.ts).
POLICY_VERSION = "2026-12-12"

_secret = os.getenv("SECRET_KEY", "").strip()
if not _secret:
    raise RuntimeError(
        "SECRET_KEY no está definida. Copia Pronosticos-back/.env.example a .env "
        "y define un SECRET_KEY fuerte (sin defaults de producción)."
    )
SECRET_KEY = _secret
ALGORITHM = "HS256"
TOKEN_EXPIRE_MINUTES = 60 * 24 * 30  # 30 días: el muro de acceso no debe pedir login a diario

router = APIRouter(prefix="/api/auth", tags=["auth"])
_bearer = HTTPBearer()
_optional_bearer = HTTPBearer(auto_error=False)


# ---------- Schemas ----------

class RegisterRequest(BaseModel):
    nombres: str
    correo: EmailStr
    password: str
    # Aceptación de las Políticas, que incluyen la mayoría de edad (18+).
    acepta_politicas: bool = False
    apellidos: str = ""
    fecha_nacimiento: Optional[date] = None
    telefono: Optional[str] = None

class LoginRequest(BaseModel):
    correo: EmailStr
    password: str

class UpdateProfileRequest(BaseModel):
    nombres: str
    apellidos: str = ""
    fecha_nacimiento: Optional[date] = None
    telefono: Optional[str] = None

class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type:   str = "bearer"
    user: dict


# ---------- Helpers ----------

def _hash(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()

def _verify(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode(), hashed.encode())

def _create_token(data: dict) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=TOKEN_EXPIRE_MINUTES)
    return jwt.encode({**data, "exp": expire}, SECRET_KEY, algorithm=ALGORITHM)


# ---------- Endpoints ----------

def _ensure_password_strength(password: str) -> None:
    if len(password) < MIN_PASSWORD_LENGTH:
        raise HTTPException(
            status_code=400,
            detail=f"La contraseña debe tener al menos {MIN_PASSWORD_LENGTH} caracteres",
        )


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(body: RegisterRequest, db: Session = Depends(get_db)):
    if not body.nombres.strip():
        raise HTTPException(status_code=400, detail="Escribe tu nombre")
    if not body.acepta_politicas:
        raise HTTPException(status_code=400, detail="Debes aceptar las Políticas para crear la cuenta")
    _ensure_password_strength(body.password)
    if db.query(models.User).filter(models.User.correo == body.correo).first():
        raise HTTPException(status_code=409, detail="El correo ya está registrado")

    user = models.User(
        nombres          = body.nombres.strip(),
        apellidos        = body.apellidos.strip(),
        fecha_nacimiento = body.fecha_nacimiento,
        correo           = body.correo.lower(),
        telefono         = body.telefono,
        hashed_password  = _hash(body.password),
        politicas_version      = POLICY_VERSION,
        politicas_aceptadas_at = datetime.now(timezone.utc),
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = _create_token({"sub": str(user.id), "correo": user.correo})
    return TokenResponse(access_token=token, user=_user_dict(user))


@router.post("/login", response_model=TokenResponse)
def login(body: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.correo == body.correo.lower()).first()
    if not user or not _verify(body.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Correo o contraseña incorrectos")

    token = _create_token({"sub": str(user.id), "correo": user.correo})
    return TokenResponse(access_token=token, user=_user_dict(user))


def _user_id_from_token(token: str) -> Optional[int]:
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return int(payload["sub"])
    except (JWTError, KeyError, ValueError):
        return None


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Security(_bearer),
    db: Session = Depends(get_db),
) -> models.User:
    user_id = _user_id_from_token(credentials.credentials)
    if user_id is None:
        raise HTTPException(status_code=401, detail="Token inválido o expirado")
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=401, detail="Usuario no encontrado")
    return user


_get_current_user = get_current_user


def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Security(_optional_bearer),
    db: Session = Depends(get_db),
) -> Optional[models.User]:
    """Usuario si el token es válido; None si no hay token o no sirve.

    Las rutas públicas no fallan con un token vencido: responden como anónimas.
    """
    if not credentials:
        return None
    user_id = _user_id_from_token(credentials.credentials)
    if user_id is None:
        return None
    return db.query(models.User).filter(models.User.id == user_id).first()


@router.get("/me")
def get_me(current_user: models.User = Depends(_get_current_user)):
    return _user_dict(current_user)


@router.put("/me")
def update_me(
    body: UpdateProfileRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(_get_current_user),
):
    current_user.nombres          = body.nombres.strip()
    current_user.apellidos        = body.apellidos.strip()
    current_user.fecha_nacimiento = body.fecha_nacimiento
    current_user.telefono         = body.telefono
    db.commit()
    db.refresh(current_user)
    return _user_dict(current_user)


@router.put("/me/password")
def change_password(
    body: ChangePasswordRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(_get_current_user),
):
    if not _verify(body.current_password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="La contraseña actual es incorrecta")
    _ensure_password_strength(body.new_password)
    current_user.hashed_password = _hash(body.new_password)
    db.commit()
    return {"detail": "Contraseña actualizada"}


def _user_dict(user: models.User) -> dict:
    return {
        "id":               user.id,
        "nombres":          user.nombres,
        "apellidos":        user.apellidos,
        "correo":           user.correo,
        "telefono":         user.telefono,
        "fecha_nacimiento": str(user.fecha_nacimiento) if user.fecha_nacimiento else None,
    }
