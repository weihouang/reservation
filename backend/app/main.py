from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from app.config import settings
from app.services.line import send_push_message, verify_line_id_token
from app.services.reminders import send_appointment_reminders

app = FastAPI(title="Gym Appointment API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class VerifyTokenRequest(BaseModel):
    id_token: str


class NotificationRequest(BaseModel):
    line_user_id: str
    message: str


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.post("/api/auth/verify")
async def verify_token(body: VerifyTokenRequest):
    try:
        payload = await verify_line_id_token(body.id_token)
        return {"valid": True, "sub": payload.get("sub"), "name": payload.get("name")}
    except Exception as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc


@app.post("/api/notifications/appointment")
async def notify_appointment(body: NotificationRequest):
    try:
        await send_push_message(body.line_user_id, body.message)
        return {"sent": True}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@app.post("/api/cron/reminders")
async def cron_reminders():
    """Trigger appointment reminders. Call from a cron job or scheduler."""
    count = await send_appointment_reminders()
    return {"reminders_sent": count}


def run():
    import uvicorn

    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
