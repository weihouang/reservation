import httpx

from app.config import settings


async def verify_line_id_token(id_token: str) -> dict:
    """Verify a LINE ID token against the LINE OAuth2 verify endpoint."""
    async with httpx.AsyncClient() as client:
        resp = await client.post(
            "https://api.line.me/oauth2/v2.1/verify",
            data={
                "id_token": id_token,
                "client_id": settings.line_channel_id,
            },
        )
        resp.raise_for_status()
        return resp.json()


async def send_push_message(line_user_id: str, message: str) -> None:
    """Send a push message to a LINE user."""
    if not settings.line_channel_access_token:
        return

    async with httpx.AsyncClient() as client:
        resp = await client.post(
            "https://api.line.me/v2/bot/message/push",
            headers={
                "Authorization": f"Bearer {settings.line_channel_access_token}",
                "Content-Type": "application/json",
            },
            json={
                "to": line_user_id,
                "messages": [{"type": "text", "text": message}],
            },
        )
        resp.raise_for_status()
