"""Custom User model for VecLiteRAG."""

from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    """Application user with unique email and research role metadata."""

    ROLE_RESEARCHER = "researcher"
    ROLE_ADMIN = "admin"
    ROLE_CHOICES = [
        (ROLE_RESEARCHER, "Researcher"),
        (ROLE_ADMIN, "Admin"),
    ]

    email = models.EmailField(unique=True)
    full_name = models.CharField(max_length=150, blank=True)
    role = models.CharField(
        max_length=20,
        choices=ROLE_CHOICES,
        default=ROLE_RESEARCHER,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    REQUIRED_FIELDS = ["email"]

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.username} ({self.email})"
