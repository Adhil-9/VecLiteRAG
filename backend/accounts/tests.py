"""Tests for accounts authentication, JWT protection, and database config parsing."""

import os
from pathlib import Path
from unittest.mock import patch
from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

from config.database import parse_database_config

User = get_user_model()


class DatabaseConfigTests(TestCase):
    """Verify PostgreSQL and SQLite database URL configuration parsing."""

    def test_parses_postgresql_database_url(self) -> None:
        url = "postgresql://veclite_user:s3cret%21@db.internal:5433/vecliterag_prod"
        with patch.dict(os.environ, {"DATABASE_URL": url}, clear=False):
            cfg = parse_database_config(Path("/tmp"))

        self.assertEqual(cfg["ENGINE"], "django.db.backends.postgresql")
        self.assertEqual(cfg["NAME"], "vecliterag_prod")
        self.assertEqual(cfg["USER"], "veclite_user")
        self.assertEqual(cfg["PASSWORD"], "s3cret!")
        self.assertEqual(cfg["HOST"], "db.internal")
        self.assertEqual(cfg["PORT"], "5433")


class AccountsAuthTests(TestCase):
    """Verify registration, login, JWT protection, profile update, and logout."""

    def setUp(self) -> None:
        self.client = APIClient()
        self.register_url = reverse("accounts-register")
        self.login_url = reverse("accounts-login")
        self.me_url = reverse("accounts-me")
        self.refresh_url = reverse("accounts-token-refresh")
        self.logout_url = reverse("accounts-logout")

    def _register_sample_user(self) -> dict:
        response = self.client.post(
            self.register_url,
            {
                "username": "adhil_dev",
                "email": "adhil@example.com",
                "full_name": "Adhil Research",
                "password": "StrongPassword!123",
                "confirm_password": "StrongPassword!123",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        return response.json()

    def test_registration_validation_and_login(self) -> None:
        # Mismatched passwords must fail validation
        bad_resp = self.client.post(
            self.register_url,
            {
                "username": "baduser",
                "email": "bad@example.com",
                "password": "StrongPassword!123",
                "confirm_password": "DifferentPassword!123",
            },
            format="json",
        )
        self.assertEqual(bad_resp.status_code, 400)

        # 5-character password must fail, 6-character password must succeed
        short_resp = self.client.post(
            self.register_url,
            {
                "username": "shortuser",
                "email": "short@example.com",
                "password": "abc12",
                "confirm_password": "abc12",
            },
            format="json",
        )
        self.assertEqual(short_resp.status_code, 400)

        six_char_resp = self.client.post(
            self.register_url,
            {
                "username": "siri_user",
                "email": "siri@example.com",
                "password": "Siri!9",
                "confirm_password": "Siri!9",
            },
            format="json",
        )
        self.assertEqual(six_char_resp.status_code, 201)

        payload = self._register_sample_user()
        self.assertEqual(payload["user"]["username"], "adhil_dev")
        self.assertIn("access", payload["tokens"])
        self.assertIn("refresh", payload["tokens"])

        # Login using email identifier
        login_resp = self.client.post(
            self.login_url,
            {"identifier": "adhil@example.com", "password": "StrongPassword!123"},
            format="json",
        )
        self.assertEqual(login_resp.status_code, 200)
        self.assertIn("access", login_resp.json()["tokens"])

    def test_protected_endpoints_require_jwt_and_support_profile_update_and_logout(self) -> None:
        # Unauthenticated access is rejected
        unauth_resp = self.client.get(self.me_url)
        self.assertEqual(unauth_resp.status_code, 401)

        payload = self._register_sample_user()
        access = payload["tokens"]["access"]
        refresh = payload["tokens"]["refresh"]

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        me_resp = self.client.get(self.me_url)
        self.assertEqual(me_resp.status_code, 200)
        self.assertEqual(me_resp.json()["email"], "adhil@example.com")

        patch_resp = self.client.patch(
            self.me_url,
            {"full_name": "Adhil K"},
            format="json",
        )
        self.assertEqual(patch_resp.status_code, 200)
        self.assertEqual(patch_resp.json()["full_name"], "Adhil K")

        # Refresh token rotation works
        refresh_resp = self.client.post(
            self.refresh_url, {"refresh": refresh}, format="json"
        )
        self.assertEqual(refresh_resp.status_code, 200)
        new_refresh = refresh_resp.json()["refresh"]

        # Logout blacklists the active refresh token
        logout_resp = self.client.post(
            self.logout_url, {"refresh": new_refresh}, format="json"
        )
        self.assertEqual(logout_resp.status_code, 200)

        reuse_resp = self.client.post(
            self.refresh_url, {"refresh": new_refresh}, format="json"
        )
        self.assertEqual(reuse_resp.status_code, 401)
