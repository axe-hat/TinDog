import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { GENDERS, profileUpdateSchema, type Gender } from "@tindog/shared";
import { api } from "../lib/api";
import { errorMessage, fieldErrors } from "../lib/forms";
import { useAuth } from "../auth/AuthContext";
import { useGeolocation } from "../hooks/useGeolocation";
import { queryClient } from "../lib/queryClient";

const GENDER_LABEL: Record<Gender, string> = { unknown: "Prefer not to say", male: "Boy", female: "Girl" };

export default function Profile() {
  const { me, reloadMe } = useAuth();
  const [params] = useSearchParams();
  const geo = useGeolocation();
  const fileInput = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({ name: "", breed: "", age: 1, gender: "unknown" as Gender, city: "", bio: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const dog = me?.dog;
  useEffect(() => {
    if (dog) setForm({ name: dog.name, breed: dog.breed, age: dog.age, gender: dog.gender, city: dog.city, bio: dog.bio });
  }, [dog]);

  if (!dog) return null;

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setStatus(null);
  }

  async function run(action: () => Promise<unknown>, ok: string) {
    setBusy(true);
    setStatus(null);
    try {
      await action();
      await reloadMe();
      void queryClient.invalidateQueries({ queryKey: ["matches"] });
      setStatus({ kind: "ok", text: ok });
    } catch (err) {
      setStatus({ kind: "error", text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  function onSave(e: FormEvent) {
    e.preventDefault();
    const fe = fieldErrors(profileUpdateSchema, form);
    setErrors(fe);
    if (Object.keys(fe).length) return;
    void run(() => api.updateProfile(form), "Profile saved! 🐶");
  }

  function onPhoto(file: File | undefined) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return setStatus({ kind: "error", text: "Photos must be 5 MB or smaller." });
    void run(() => api.uploadPhoto(file), "New photo uploaded 📸");
  }

  return (
    <main className="app-shell py-4">
      <div className="container" style={{ maxWidth: 760 }}>
        {params.get("welcome") && (
          <div className="alert alert-light border shadow-sm">
            Welcome to TinDog! Add a photo and a bio, share your location for nearby matches, then head to <strong>Discover</strong>.
          </div>
        )}
        <h1 className="h4 fw-bold mb-4">Your dog's profile</h1>
        <div className="row g-4">
          <div className="col-md-4 text-center">
            <img className="profile-photo" src={dog.photoUrl} alt={dog.name} />
            <div className="d-flex flex-column gap-2 align-items-center mt-3">
              <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
              <button className="btn btn-tindog btn-sm" disabled={busy} onClick={() => fileInput.current?.click()}>📸 Upload photo</button>
              <button className="btn btn-outline-danger btn-sm rounded-pill" disabled={busy} onClick={() => void run(api.newAvatar, "Fresh avatar generated 🎲")}>
                🎲 Random avatar
              </button>
            </div>
            <div className="mt-4 small">
              {dog.location ? (
                <>📍 Location shared · <button className="btn btn-link btn-sm p-0" onClick={() => void geo.clear()}>remove</button></>
              ) : (
                <button className="btn btn-link btn-sm p-0 text-danger" disabled={geo.busy} onClick={() => void geo.share()}>
                  {geo.busy ? "Locating…" : "📍 Share location for nearby matches"}
                </button>
              )}
              {geo.error && <div className="text-danger">{geo.error}</div>}
            </div>
            <p className="text-muted-2 small mt-2 mb-0">{me.email}</p>
          </div>

          <div className="col-md-8">
            <form onSubmit={onSave} className="card border-0 shadow-sm p-3" noValidate>
              {status && <div className={`alert py-2 alert-${status.kind === "ok" ? "success" : "danger"}`} role="status">{status.text}</div>}
              <div className="row g-3">
                <div className="col-sm-6">
                  <label className="form-label" htmlFor="name">Name</label>
                  <input id="name" className={`form-control ${errors.name ? "is-invalid" : ""}`} value={form.name} onChange={(e) => update("name", e.target.value)} />
                  {errors.name && <div className="invalid-feedback">{errors.name}</div>}
                </div>
                <div className="col-sm-6">
                  <label className="form-label" htmlFor="breed">Breed</label>
                  <input id="breed" className="form-control" value={form.breed} onChange={(e) => update("breed", e.target.value)} />
                </div>
                <div className="col-4">
                  <label className="form-label" htmlFor="age">Age</label>
                  <input id="age" type="number" min={0} max={30} className={`form-control ${errors.age ? "is-invalid" : ""}`} value={form.age}
                    onChange={(e) => update("age", Number(e.target.value))} />
                  {errors.age && <div className="invalid-feedback">{errors.age}</div>}
                </div>
                <div className="col-8">
                  <label className="form-label" htmlFor="gender">Gender</label>
                  <select id="gender" className="form-select" value={form.gender} onChange={(e) => update("gender", e.target.value as Gender)}>
                    {GENDERS.map((g) => <option key={g} value={g}>{GENDER_LABEL[g]}</option>)}
                  </select>
                </div>
                <div className="col-12">
                  <label className="form-label" htmlFor="city">City</label>
                  <input id="city" className="form-control" value={form.city} onChange={(e) => update("city", e.target.value)} />
                </div>
                <div className="col-12">
                  <label className="form-label" htmlFor="bio">Bio</label>
                  <textarea id="bio" className={`form-control ${errors.bio ? "is-invalid" : ""}`} rows={3} maxLength={280} value={form.bio}
                    onChange={(e) => update("bio", e.target.value)} />
                  <div className="form-text text-end">{form.bio.length}/280</div>
                </div>
              </div>
              <button className="btn btn-tindog mt-2 align-self-start px-4" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button>
            </form>
          </div>
        </div>
      </div>
    </main>
  );
}
