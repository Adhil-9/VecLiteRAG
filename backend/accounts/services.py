"""Business logic for user accounts and JWT authentication."""

from typing import Any
from django.contrib.auth import authenticate, get_user_model
from django.db import transaction
from rest_framework.exceptions import AuthenticationFailed, ValidationError
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from accounts.serializers import UserProfileSerializer
from config.responses import build_module_status

User = get_user_model()


def issue_tokens_for_user(user: Any) -> dict[str, str]:
    """Generate a JWT refresh/access token pair for the given user."""
    refresh = RefreshToken.for_user(user)
    return {
        "refresh": str(refresh),
        "access": str(refresh.access_token),
    }


@transaction.atomic
def register_user(validated_data: dict[str, Any]) -> dict[str, Any]:
    """Create a new user account and issue initial JWT tokens."""
    user = User.objects.create_user(
        username=validated_data["username"],
        email=validated_data["email"],
        full_name=validated_data.get("full_name", "").strip(),
        password=validated_data["password"],
    )
    return {
        "user": UserProfileSerializer(user).data,
        "tokens": issue_tokens_for_user(user),
    }


def authenticate_user(identifier: str, password: str) -> dict[str, Any]:
    """Authenticate a user by username or email and return profile + JWT tokens."""
    cleaned_identifier = identifier.strip()
    username = cleaned_identifier

    if "@" in cleaned_identifier:
        matched = User.objects.filter(email__iexact=cleaned_identifier).first()
        if matched:
            username = matched.username

    user = authenticate(username=username, password=password)
    if user is None:
        raise AuthenticationFailed("Invalid username/email or password.")
    if not user.is_active:
        raise AuthenticationFailed("This user account is inactive.")

    return {
        "user": UserProfileSerializer(user).data,
        "tokens": issue_tokens_for_user(user),
    }


def blacklist_refresh_token(refresh_token: str) -> None:
    """Invalidate a refresh token on logout."""
    try:
        token = RefreshToken(refresh_token)
        token.blacklist()
    except TokenError as exc:
        raise ValidationError({"refresh": "Invalid or expired refresh token."}) from exc


def update_user_profile(user: Any, validated_data: dict[str, Any]) -> dict[str, Any]:
    """Persist validated profile updates for the authenticated user."""
    for field, value in validated_data.items():
        setattr(user, field, value.strip() if isinstance(value, str) else value)
    user.save(update_fields=[*validated_data.keys(), "updated_at"])
    return UserProfileSerializer(user).data


def get_accounts_module_status() -> dict[str, Any]:
    """Return Phase 2 readiness status for the accounts module."""
    return build_module_status(
        module="accounts",
        phase=2,
        summary="JWT authentication, custom User model, and protected endpoints are active.",
        capabilities=[
            "User registration & login (username or email)",
            "JWT access & rotating refresh tokens",
            "Token blacklist logout & profile management",
        ],
        status="healthy",
    )
