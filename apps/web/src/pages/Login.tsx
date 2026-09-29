import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { loginSchema } from "@tindog/shared";
import { useAuth } from "../auth/AuthContext";
import { errorMessage, fieldErrors } from "../lib/forms";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || "/discover";

  const [form, setForm] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const fe = fieldErrors(loginSchema, form);
    setErrors(fe);
    if (Object.keys(fe).length) return;
    setError(null);
    setBusy(true);
    try {
      await login(form.email, form.password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app-shell d-flex align-items-center py-5">
      <div className="container">
        <div className="auth-card">
          <h1 className="h3 fw-bold text-center mb-1">Welcome back 🐾</h1>
          <p className="text-center text-muted-2 mb-4">Log in to keep swiping.</p>
          {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
          <form onSubmit={onSubmit} noValidate>
            <div className="mb-3">
              <label className="form-label" htmlFor="email">Email</label>
              <input id="email" type="email" className={`form-control ${errors.email ? "is-invalid" : ""}`} value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" />
              {errors.email && <div className="invalid-feedback">{errors.email}</div>}
            </div>
            <div className="mb-4">
              <label className="form-label" htmlFor="password">Password</label>
              <input id="password" type="password" className={`form-control ${errors.password ? "is-invalid" : ""}`} value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="current-password" />
              {errors.password && <div className="invalid-feedback">{errors.password}</div>}
            </div>
            <button className="btn btn-tindog w-100" disabled={busy}>{busy ? "Logging in…" : "Log in"}</button>
          </form>
          <p className="text-center mt-3 mb-0 text-muted-2">
            New here? <Link to="/signup" className="text-danger fw-semibold">Create an account</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
