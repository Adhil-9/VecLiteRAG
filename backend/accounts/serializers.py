"""Serializers for user registration, login, and profile endpoints."""

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

User = get_user_model()


class UserProfileSerializer(serializers.ModelSerializer):
    """Read-only serializer for authenticated user profile details."""

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "email",
            "full_name",
            "role",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "username", "role", "created_at", "updated_at")


class UpdateProfileSerializer(serializers.ModelSerializer):
    """Serializer for updating mutable profile fields."""

    class Meta:
        model = User
        fields = ("full_name", "email")

    def validate_email(self, value: str) -> str:
        normalized = value.strip().lower()
        user = self.instance
        if User.objects.filter(email__iexact=normalized).exclude(pk=user.pk).exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return normalized


class RegisterSerializer(serializers.Serializer):
    """Validate new user registration payload."""

    username = serializers.CharField(min_length=3, max_length=150)
    email = serializers.EmailField()
    full_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    password = serializers.CharField(write_only=True, min_length=6)
    confirm_password = serializers.CharField(write_only=True, min_length=6)

    def validate_username(self, value: str) -> str:
        cleaned = value.strip()
        if User.objects.filter(username__iexact=cleaned).exists():
            raise serializers.ValidationError("This username is already taken.")
        return cleaned

    def validate_email(self, value: str) -> str:
        normalized = value.strip().lower()
        if User.objects.filter(email__iexact=normalized).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return normalized

    def validate(self, attrs: dict) -> dict:
        if attrs["password"] != attrs["confirm_password"]:
            raise serializers.ValidationError(
                {"confirm_password": "Passwords do not match."}
            )
        validate_password(attrs["password"])
        return attrs


class LoginSerializer(serializers.Serializer):
    """Validate user credentials for JWT issuance."""

    identifier = serializers.CharField(
        help_text="Username or email address",
    )
    password = serializers.CharField(write_only=True)


class LogoutSerializer(serializers.Serializer):
    """Validate refresh token payload for logout."""

    refresh = serializers.CharField()
