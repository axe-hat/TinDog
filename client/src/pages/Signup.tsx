import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { ApiError } from "../api";

export function Signup() {
  const { signup } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ email: "", password: "", dogName: "", breed: "", city: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function update(key: keyof typeof form) {
    return (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signup(form);
      navigate("/discover", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app-shell d-flex align-items-center py-5">
      <div className="container">
        <div className="auth-card">
          <h1 className="h3 fw-bold text-center mb-1">Create your dog's profile</h1>
          <p className="text-center text-muted-2 mb-4">Free forever on the Chihuahua plan.</p>
          {error && <div className="alert alert-danger py-2">{error}</div>}
          <form onSubmit={onSubmit}>
            <div className="row g-3">
              <div className="col-12">
                <label className="form-label">Dog's name</label>
                <input className="form-control" required value={form.dogName} onChange={update("dogName")} placeholder="e.g. Buddy" />
              </div>
              <div className="col-sm-7">
                <label className="form-label">Breed</label>
                <input className="form-control" value={form.breed} onChange={update("breed")} placeholder="e.g. Labrador" />
              </div>
              <div className="col-sm-5">
                <label className="form-label">City</label>
                <input className="form-control" value={form.city} onChange={update("city")} placeholder="e.g. Austin" />
              </div>
              <div className="col-12">
                <label className="form-label">Email</label>
                <input type="email" className="form-control" required value={form.email} onChange={update("email")} autoComplete="email" />
              </div>
              <div className="col-12">
                <label className="form-label">Password</label>
                <input type="password" className="form-control" required minLength={6} value={form.password} onChange={update("password")} autoComplete="new-password" />
                <div className="form-text">At least 6 characters.</div>
              </div>
            </div>
            <button className="btn btn-tindog w-100 mt-4" disabled={busy}>{busy ? "Creating…" : "Join TinDog"}</button>
          </form>
          <p className="text-center mt-3 mb-0 text-muted-2">
            Already have an account? <Link to="/login" className="text-danger fw-semibold">Log in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
