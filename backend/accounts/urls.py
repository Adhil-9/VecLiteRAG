"""URL routing for accounts app."""

from django.urls import path

from accounts.views import (
    AccountsStatusView,
    LoginView,
    LogoutView,
    MeView,
    RefreshTokenView,
    RegisterView,
)

urlpatterns = [
    path("register/", RegisterView.as_view(), name="accounts-register"),
    path("login/", LoginView.as_view(), name="accounts-login"),
    path("token/refresh/", RefreshTokenView.as_view(), name="accounts-token-refresh"),
    path("logout/", LogoutView.as_view(), name="accounts-logout"),
    path("me/", MeView.as_view(), name="accounts-me"),
    path("status/", AccountsStatusView.as_view(), name="accounts-status"),
]
