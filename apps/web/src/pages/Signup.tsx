import { useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { signupSchema } from "@tindog/shared";
import { useAuth } from "../auth/AuthContext";
import { errorMessage, fieldErrors } from "../lib/forms";

const FIELDS = [
  { key: "dogName", label: "Dog's name", placeholder: "e.g. Buddy", col: "col-12" },
  { key: "breed", label: "Breed", placeholder: "e.g. Labrador", col: "col-sm-7" },
  { key: "city", label: "City", placeholder: "e.g. Austin", col: "col-sm-5" },
  { key: "email", label: "Email", type: "email", autoComplete: "email", col: "col-12" },
  { key: "password", label: "Password", type: "password", autoComplete: "new-password", col: "col-12", hint: "At least 8 characters." },
] as const;

type Form = Record<(typeof FIELDS)[number]["key"], string>;

export default function Signup() {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState<Form>({ email: "", password: "", dogName: "", breed: "", city: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const update = (key: keyof Form) => (e: ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const fe = fieldErrors(signupSchema, form);
    setErrors(fe);
    if (Object.keys(fe).length) return;
    setError(null);
    setBusy(true);
    try {
      await signup(form);
      navigate("/profile?welcome=1", { replace: true });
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
          <h1 className="h3 fw-bold text-center mb-1">Create your dog's profile</h1>
          <p className="text-center text-muted-2 mb-4">Free forever on the Chihuahua plan.</p>
          {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
          <form onSubmit={onSubmit} noValidate>
            <div className="row g-3">
              {FIELDS.map((f) => (
                <div className={f.col} key={f.key}>
                  <label className="form-label" htmlFor={f.key}>{f.label}</label>
                  <input
                    id={f.key}
                    className={`form-control ${errors[f.key] ? "is-invalid" : ""}`}
                    type={"type" in f ? f.type : "text"}
                    autoComplete={"autoComplete" in f ? f.autoComplete : undefined}
                    placeholder={"placeholder" in f ? f.placeholder : undefined}
                    value={form[f.key]}
                    onChange={update(f.key)}
                  />
                  {errors[f.key] ? (
                    <div className="invalid-feedback">{errors[f.key]}</div>
                  ) : (
                    "hint" in f && <div className="form-text">{f.hint}</div>
                  )}
                </div>
              ))}
            </div>
            <button className="btn btn-tindog w-100 mt-4" disabled={busy}>{busy ? "Creating…" : "Join TinDog"}</button>
          </form>
          <p className="text-center mt-3 mb-0 text-muted-2">
            Already have an account? <Link to="/login" className="text-danger fw-semibold">Log in</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
