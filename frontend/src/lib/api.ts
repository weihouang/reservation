const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';

export async function verifyLineToken(idToken: string) {
  const res = await fetch(`${API_URL}/api/auth/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id_token: idToken }),
  });
  if (!res.ok) throw new Error('Token verification failed');
  return res.json();
}

export async function sendAppointmentNotification(
  lineUserId: string,
  message: string,
) {
  const res = await fetch(`${API_URL}/api/notifications/appointment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ line_user_id: lineUserId, message }),
  });
  if (!res.ok) throw new Error('Failed to send notification');
  return res.json();
}
