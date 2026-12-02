
import os
import sqlite3
from pathlib import Path
from datetime import datetime, timedelta, timezone

import jwt
from pwdlib import PasswordHash
from fastapi import APIRouter, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field, EmailStr


# --------------------------------------------------
# Configuration
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

DB_PATH = DATA_DIR / "users.sqlite3"

SECRET_KEY = os.getenv(
    "COGNICODE_JWT_SECRET",
    "CHANGE-THIS-SECRET-BEFORE-DEPLOYMENT"
)

ALGORITHM = "HS256"
TOKEN_EXPIRE_MINUTES = 60 * 24

password_hasher = PasswordHash.recommended()
security = HTTPBearer()
router = APIRouter(prefix="/api/auth", tags=["Authentication"])


# --------------------------------------------------
# Database
# --------------------------------------------------

def get_connection():
    connection = sqlite3.connect(DB_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
    return connection


def initialize_auth_db():
    with get_connection() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE COLLATE NOCASE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'student',
                created_at TEXT NOT NULL
            )
        """)


initialize_auth_db()


# --------------------------------------------------
# Request models
# --------------------------------------------------

class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


# --------------------------------------------------
# Password and token helpers
# --------------------------------------------------

def create_access_token(user_id: str, role: str):
    expires = datetime.now(timezone.utc) + timedelta(
        minutes=TOKEN_EXPIRE_MINUTES
    )

    payload = {
        "sub": user_id,
        "role": role,
        "exp": expires,
    }

    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    token = credentials.credentials

    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )

        user_id = payload.get("sub")

        if not user_id:
            raise HTTPException(
                status_code=401,
                detail="Invalid authentication token"
            )

    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token"
        )

    with get_connection() as conn:
        user = conn.execute(
            "SELECT id, name, email, role FROM users WHERE id = ?",
            (user_id,)
        ).fetchone()

    if not user:
        raise HTTPException(
            status_code=401,
            detail="User account not found"
        )

    return dict(user)


# --------------------------------------------------
# Registration
# --------------------------------------------------

@router.post("/register")
def register(data: RegisterRequest):
    import uuid

    user_id = str(uuid.uuid4())
    password_hash = password_hasher.hash(data.password)

    try:
        with get_connection() as conn:
            conn.execute(
                """
                INSERT INTO users (
                    id, name, email, password_hash, role, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    user_id,
                    data.name.strip(),
                    str(data.email).lower(),
                    password_hash,
                    "student",
                    datetime.now(timezone.utc).isoformat()
                )
            )

    except sqlite3.IntegrityError:
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists"
        )

    return {
        "message": "Registration successful",
        "user_id": user_id,
        "role": "student"
    }


# --------------------------------------------------
# Login
# --------------------------------------------------

@router.post("/login")
def login(data: LoginRequest):
    with get_connection() as conn:
        user = conn.execute(
            """
            SELECT id, name, email, password_hash, role
            FROM users
            WHERE email = ?
            """,
            (str(data.email).lower(),)
        ).fetchone()

    if not user or not password_hasher.verify(
        data.password,
        user["password_hash"]
    ):
        raise HTTPException(
            status_code=401,
            detail="Incorrect email or password"
        )

    token = create_access_token(user["id"], user["role"])

    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user["id"],
            "name": user["name"],
            "email": user["email"],
            "role": user["role"]
        }
    }


# --------------------------------------------------
# Current authenticated user
# --------------------------------------------------

@router.get("/me")
def get_me(user: dict = Depends(get_current_user)):
    return user
