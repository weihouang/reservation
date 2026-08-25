import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { format, parseISO, setHours, setMinutes, startOfDay } from "date-fns";
import {
  clearAdminPin,
  createBlockedTime,
  deleteBlockedTime,
  getAdminPin,
  listBlockedTimes,
  verifyAdminPin,
} from "../lib/adminApi";
import type { BlockedTime } from "../types";
import "./AdminPage.css";

const BLOCK_START_OPTIONS = Array.from({ length: 33 }, (_, i) => {
  const totalMinutes = 7 * 60 + i * 30;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return {
    label: format(setMinutes(setHours(new Date(), hours), minutes), "h:mm a"),
    hours,
    minutes,
  };
});

const BLOCK_END_OPTIONS = Array.from({ length: 34 }, (_, i) => {
  const totalMinutes = 7 * 60 + (i + 1) * 30;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return {
    label: format(setMinutes(setHours(new Date(), hours), minutes), "h:mm a"),
    hours,
    minutes,
  };
});

function buildIso(date: Date, hours: number, minutes: number): string {
  return setMinutes(setHours(startOfDay(date), hours), minutes).toISOString();
}

export function AdminPage() {
  const [authed, setAuthed] = useState(() => Boolean(getAdminPin()));
  const [pin, setPin] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [blocked, setBlocked] = useState<BlockedTime[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedDate, setSelectedDate] = useState(
    format(startOfDay(new Date()), "yyyy-MM-dd"),
  );
  const [startTime, setStartTime] = useState("8:0");
  const [endTime, setEndTime] = useState("9:0");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const endOptions = useMemo(() => {
    const [sh, sm] = startTime.split(":").map(Number);
    const startMins = sh * 60 + sm;
    return BLOCK_END_OPTIONS.filter(
      (t) => t.hours * 60 + t.minutes > startMins,
    );
  }, [startTime]);

  const fetchBlocked = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listBlockedTimes();
      setBlocked(data);
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to load",
      });
      if (!getAdminPin()) setAuthed(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authed) fetchBlocked();
  }, [authed, fetchBlocked]);

  useEffect(() => {
    if (endOptions.length === 0) return;
    const [eh, em] = endTime.split(":").map(Number);
    const endMins = eh * 60 + em;
    const [sh, sm] = startTime.split(":").map(Number);
    if (endMins <= sh * 60 + sm) {
      const first = endOptions[0];
      setEndTime(`${first.hours}:${first.minutes}`);
    }
  }, [startTime, endTime, endOptions]);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError(null);

    try {
      const ok = await verifyAdminPin(pin);
      if (ok) {
        setAuthed(true);
        setPin("");
      } else {
        setLoginError("PIN 錯誤，請重試");
      }
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoggingIn(false);
    }
  }

  function handleLogout() {
    clearAdminPin();
    setAuthed(false);
    setBlocked([]);
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);

    const [sh, sm] = startTime.split(":").map(Number);
    const [eh, em] = endTime.split(":").map(Number);
    const date = startOfDay(new Date(`${selectedDate}T00:00:00`));

    try {
      await createBlockedTime({
        start_time: buildIso(date, sh, sm),
        end_time: buildIso(date, eh, em),
        reason: reason.trim() || undefined,
      });
      setReason("");
      setMessage({ type: "success", text: "已新增不開放時段" });
      fetchBlocked();
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to create",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("確定要刪除此不開放時段？")) return;

    setDeletingId(id);
    setMessage(null);

    try {
      await deleteBlockedTime(id);
      setMessage({ type: "success", text: "已刪除" });
      fetchBlocked();
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to delete",
      });
    } finally {
      setDeletingId(null);
    }
  }

  if (!authed) {
    return (
      <div className="admin">
        <div className="admin-login">
          <div className="admin-login__icon">🔒</div>
          <h1 className="admin-login__title">管理後台</h1>
          <p className="admin-login__subtitle">
            輸入管理員 PIN 以管理不開放時段
          </p>

          <form className="admin-login__form" onSubmit={handleLogin}>
            <input
              type="password"
              inputMode="numeric"
              className="admin-login__input"
              placeholder="Admin PIN"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              autoFocus
            />
            {loginError && <p className="admin-login__error">{loginError}</p>}
            <button
              type="submit"
              className="admin-login__btn"
              disabled={!pin || loggingIn}
            >
              {loggingIn ? "驗證中…" : "進入"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="admin">
      <header className="admin__header">
        <div>
          <h1 className="admin__title">不開放時段管理</h1>
          <p className="admin__subtitle">設定健身房不對外開放的時間</p>
        </div>
        <button type="button" className="admin__logout" onClick={handleLogout}>
          登出
        </button>
      </header>

      {message && (
        <div className={`admin__alert admin__alert--${message.type}`}>
          {message.text}
        </div>
      )}

      <section className="admin-card">
        <h2 className="admin-card__title">新增不開放時段</h2>
        <form className="admin-form" onSubmit={handleCreate}>
          <label className="admin-form__field">
            <span>日期</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              required
            />
          </label>

          <div className="admin-form__row">
            <label className="admin-form__field">
              <span>開始</span>
              <select
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              >
                {BLOCK_START_OPTIONS.map((t) => (
                  <option
                    key={`s-${t.hours}-${t.minutes}`}
                    value={`${t.hours}:${t.minutes}`}
                  >
                    {t.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="admin-form__field">
              <span>結束</span>
              <select
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              >
                {endOptions.map((t) => (
                  <option
                    key={`e-${t.hours}-${t.minutes}`}
                    value={`${t.hours}:${t.minutes}`}
                  >
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="admin-form__field">
            <span>原因（選填）</span>
            <input
              type="text"
              placeholder="例：設備維護、私人活動"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>

          <button
            type="submit"
            className="admin-form__submit"
            disabled={submitting}
          >
            {submitting ? "新增中…" : "新增不開放時段"}
          </button>
        </form>
      </section>

      <section className="admin-card">
        <h2 className="admin-card__title">目前 / 即將生效</h2>

        {loading ? (
          <p className="admin-empty">載入中…</p>
        ) : blocked.length === 0 ? (
          <p className="admin-empty">目前沒有不開放時段</p>
        ) : (
          <ul className="admin-list">
            {blocked.map((item) => (
              <li key={item.id} className="admin-list__item">
                <div>
                  <p className="admin-list__time">
                    {format(parseISO(item.start_time), "M/d (EEE) h:mm a")}
                    {" – "}
                    {format(parseISO(item.end_time), "h:mm a")}
                  </p>
                  {item.reason && (
                    <p className="admin-list__reason">{item.reason}</p>
                  )}
                </div>
                <button
                  type="button"
                  className="admin-list__delete"
                  disabled={deletingId === item.id}
                  onClick={() => handleDelete(item.id)}
                >
                  {deletingId === item.id ? "…" : "刪除"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="admin__footer">
        此頁面不會出現在公開預約 App 中。請妥善保管 PIN 與網址。
      </p>
    </div>
  );
}
