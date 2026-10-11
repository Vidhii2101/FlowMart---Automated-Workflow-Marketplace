"""Backward-compatible imports for the security module."""

from .core.security import (  # noqa: F401
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)
