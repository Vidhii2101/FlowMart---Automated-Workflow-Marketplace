"""Thin wrapper around the Composio SDK: identity, connection links, verification."""

from composio import Composio

from ..core.config import settings


class ComposioError(Exception):
    pass


def composio_user_id(user_id: int) -> str:
    if not user_id:
        raise ComposioError("A user id is required for Composio")
    return f"user_{int(user_id)}"


def client(provider=None) -> Composio:
    if not settings.composio_api_key:
        raise ComposioError("COMPOSIO_API_KEY is not set in backend/.env")
    kwargs = {"api_key": settings.composio_api_key}
    if provider is not None:
        kwargs["provider"] = provider
    return Composio(**kwargs)


def oauth_callback_url(connection_hint: str = "") -> str:
    base = settings.frontend_url.rstrip("/") + "/oauth/callback"
    return f"{base}?{connection_hint}" if connection_hint else base


def create_connection_link(user_id: int, toolkit_slug: str) -> tuple[str, str]:
    """Start OAuth for one toolkit through a Tool Router session.

    Returns (connected_account_id, redirect_url). The account starts as INITIATED.
    """
    try:
        session = client().create(
            user_id=composio_user_id(user_id),
            toolkits=[toolkit_slug],
            manage_connections={"enable": True, "callback_url": oauth_callback_url()},
            multi_account={"enable": True},
        )
        request = session.authorize(toolkit_slug, callback_url=oauth_callback_url(f"toolkit={toolkit_slug}"))
    except ComposioError:
        raise
    except Exception as exc:
        raise ComposioError(f"Could not create a {toolkit_slug} connection link: {exc}") from exc
    if not request.id or not request.redirect_url:
        raise ComposioError("Composio did not return a connection link")
    return request.id, request.redirect_url


def account_status(connected_account_id: str) -> str:
    """Return the Composio status of a connected account, e.g. ACTIVE or INITIATED."""
    try:
        account = client().connected_accounts.get(connected_account_id)
    except ComposioError:
        raise
    except Exception as exc:
        raise ComposioError(f"Could not check the connected account: {exc}") from exc
    return str(getattr(account, "status", "") or "").upper()


def delete_account(connected_account_id: str) -> None:
    try:
        client().connected_accounts.delete(connected_account_id)
    except Exception as exc:  # already gone counts as deleted
        if "not found" not in str(exc).lower() and "404" not in str(exc):
            raise ComposioError(f"Could not delete the connected account: {exc}") from exc
