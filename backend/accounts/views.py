"""DRF views for accounts authentication and profile endpoints."""

from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenRefreshView

from accounts.serializers import (
    LoginSerializer,
    LogoutSerializer,
    RegisterSerializer,
    UpdateProfileSerializer,
    UserProfileSerializer,
)
from accounts.services import (
    authenticate_user,
    blacklist_refresh_token,
    get_accounts_module_status,
    register_user,
    update_user_profile,
)


class RegisterView(APIView):
    """Register a new VecLiteRAG user and return JWT credentials."""

    permission_classes = [AllowAny]

    def post(self, request: Request) -> Response:
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payload = register_user(serializer.validated_data)
        return Response(payload, status=status.HTTP_201_CREATED)


class LoginView(APIView):
    """Authenticate an existing user and issue JWT tokens."""

    permission_classes = [AllowAny]

    def post(self, request: Request) -> Response:
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payload = authenticate_user(
            identifier=serializer.validated_data["identifier"],
            password=serializer.validated_data["password"],
        )
        return Response(payload, status=status.HTTP_200_OK)


class RefreshTokenView(TokenRefreshView):
    """Issue a new JWT access token from a valid refresh token."""

    permission_classes = [AllowAny]


class LogoutView(APIView):
    """Blacklist the supplied refresh token on sign-out."""

    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        blacklist_refresh_token(serializer.validated_data["refresh"])
        return Response({"detail": "Signed out successfully."}, status=status.HTTP_200_OK)


class MeView(APIView):
    """Retrieve or update the authenticated user's profile."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(UserProfileSerializer(request.user).data)

    def patch(self, request: Request) -> Response:
        serializer = UpdateProfileSerializer(
            instance=request.user,
            data=request.data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)
        updated = update_user_profile(request.user, serializer.validated_data)
        return Response(updated, status=status.HTTP_200_OK)


class AccountsStatusView(APIView):
    """Return accounts module status."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(get_accounts_module_status())
