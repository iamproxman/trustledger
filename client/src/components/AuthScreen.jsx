import React, { useState } from "react";
import { Lock, RefreshCw, ShieldCheck, Users } from "lucide-react";
import { apiRequest, setToken } from "../api.js";

export default function AuthScreen({ onAuth }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", handle: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const update = (k) => (e) => setForm((prev) => ({ ...prev, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const path = mode === "login" ? "/auth/login" : "/auth/register";
      const payload =
        mode === "login"
          ? { email: form.email, password: form.password }
          : { name: form.name, email: form.email, handle: form.handle, password: form.password };
      const data = await apiRequest(path, { method: "POST", body: payload });
      setToken(data.token);
      onAuth(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-hero">
        <div className="auth-brand">
          <div className="auth-logo">
            <ShieldCheck size={20} />
          </div>
          TrustLedger
        </div>

        <div>
          <h1>Offline expenses, settled on mutual trust.</h1>
          <p>
            A GPay-style shared ledger for cash payments and forgotten splits. Every entry requires
            both sides to confirm—no spam, no mystery IOUs, no rounding errors.
          </p>
          <div className="auth-features">
            <div className="auth-feat">
              <Users size={16} />
              Double-handshake confirmation &amp; dispute trail
            </div>
            <div className="auth-feat">
              <RefreshCw size={16} />
              Cycle settlement with minimum-cash-flow simplification
            </div>
            <div className="auth-feat">
              <Lock size={16} />
              Private notes &amp; built-in spam protection
            </div>
          </div>
        </div>

        <div style={{ fontSize: 12.5, opacity: 0.72 }}>
          Built for clarity · Private to your circle · Zero real money moved
        </div>
      </div>

      <div className="auth-card-wrap">
        <div className="auth-card">
          <div className="auth-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`auth-tab ${mode === "login" ? "active" : ""}`}
              onClick={() => {
                setMode("login");
                setError("");
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className={`auth-tab ${mode === "register" ? "active" : ""}`}
              onClick={() => {
                setMode("register");
                setError("");
              }}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={submit} style={{ display: "grid", gap: 14 }}>
            {mode === "register" && (
              <>
                <div className="field">
                  <label htmlFor="name">Full Name</label>
                  <input
                    id="name"
                    className="input"
                    required
                    placeholder="Manas Shinde"
                    value={form.name}
                    onChange={update("name")}
                  />
                </div>
                <div className="field">
                  <label htmlFor="handle">Unique Handle</label>
                  <input
                    id="handle"
                    className="input mono"
                    required
                    placeholder="manas_dev"
                    value={form.handle}
                    onChange={update("handle")}
                  />
                </div>
              </>
            )}

            <div className="field">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                type="email"
                className="input"
                required
                placeholder="you@example.com"
                value={form.email}
                onChange={update("email")}
              />
            </div>

            <div className="field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                className="input"
                required
                minLength={mode === "register" ? 8 : 1}
                placeholder={mode === "register" ? "Minimum 8 characters" : "Your password"}
                value={form.password}
                onChange={update("password")}
              />
            </div>

            {error && (
              <div
                role="alert"
                style={{
                  background: "var(--debt-soft)",
                  color: "var(--debt)",
                  border: "1px solid var(--debt-border)",
                  padding: "9px 12px",
                  borderRadius: 10,
                  fontSize: 13,
                }}
              >
                {error}
              </div>
            )}

            <button className="btn btn-primary" type="submit" disabled={loading} style={{ padding: "11px 14px" }}>
              {loading ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
