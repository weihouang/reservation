import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "./Layout.css";

export function Layout({ children }: { children: React.ReactNode }) {
  const { profile, isReady, isLoggedIn, login } = useAuth();
  const location = useLocation();

  const isMyAppointment = location.pathname === "/my-appointments";

  if (!isReady) {
    return (
      <div className="loading-screen">
        <div className="spinner" />
        <p>Loading…</p>
      </div>
    );
  }

  if (!isLoggedIn) {
    return (
      <div className="loading-screen">
        <p className="layout__login-msg">請使用 LINE 登入以預約健身房</p>
        <button type="button" className="layout__login-btn" onClick={login}>
          LINE 登入
        </button>
      </div>
    );
  }

  return (
    <div className="layout">
      <header className="layout__header">
        <div>
          <h1 className="layout__title">健身房預約</h1>
          {profile && (
            <p className="layout__user">您好, {profile.displayName}</p>
          )}
        </div>
        {profile?.pictureUrl && (
          <img src={profile.pictureUrl} alt="" className="layout__avatar" />
        )}
      </header>

      <main className="layout__main">{children}</main>

      <nav className="layout__nav">
        <div className="nav-segment">
          <div
            className={`nav-indicator ${isMyAppointment ? "right" : "left"}`}
          />

          <NavLink to="/" className="nav-link">
            預約
          </NavLink>

          <NavLink to="/my-appointments" className="nav-link">
            預約紀錄
          </NavLink>
        </div>
      </nav>
    </div>
  );
}
