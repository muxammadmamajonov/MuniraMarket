from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.users import UserPublic


class SessionResponse(BaseModel):
    """Returned by every login and by ``GET /auth/session``.

    ``csrf_token`` must be kept in memory by the client and sent as ``X-CSRF-Token`` on every
    state-changing request. The session token itself is only ever in the HTTP-only cookie.
    """

    user: UserPublic
    csrf_token: str


class OidcConfig(BaseModel):
    enabled: bool


class AuthConfigResponse(BaseModel):
    telegram_oidc: OidcConfig


class OidcStartRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # Same-origin path to land on after signing in (e.g. ``/uz/orders``). Anything else is
    # replaced by ``/`` on the server. ``/<locale>/auth/app`` marks a sign-in the mobile app
    # started: it is finished with ``POST /auth/telegram/oidc/complete``.
    return_to: Annotated[str | None, Field(max_length=512)] = None


class OidcStartResponse(BaseModel):
    # Navigate the browser here (top-level navigation, not a popup or fetch).
    authorization_url: str


class OidcCompleteRequest(BaseModel):
    """What Telegram's redirect handed to the mobile app through ``/<locale>/auth/app``."""

    model_config = ConfigDict(extra="forbid")

    state: Annotated[str, Field(min_length=1, max_length=64)]
    code: Annotated[str, Field(min_length=1, max_length=1024)]
