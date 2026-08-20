import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api";
import { useAuth } from "../auth/AuthContext";

export function Profile() {
  const { dog, setDog, email } = useAuth();
  const [form, setForm] = useState({ name: "", breed: "", age: 1, gender: "unknown", city: "", bio: "" });
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (dog) {
      setForm({
        name: dog.name, breed: dog.breed, age: dog.age,
        gender: dog.gender, city: dog.city, bio: dog.bio,
      });
    }
  }, [dog]);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setSaved(false);
  }

  async function save(e: FormEvent, regeneratePhoto = false) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api.updateProfile({ ...form, regeneratePhoto });
      setDog(r.dog);
      setSaved(true);
    } finally {
      setBusy(false);
    }
  }

  if (!dog) return null;

  return (
    <div className="app-shell py-4">
      <div className="container" style={{ maxWidth: 720 }}>
        <h1 className="h4 fw-bold mb-4">Your dog's profile</h1>
        <div className="row g-4">
          <div className="col-md-4 text-center">
            <img className="profile-photo" src={dog.photo} alt={dog.name} />
            <div className="mt-3">
              <button className="btn btn-outline-danger btn-sm rounded-pill" disabled={busy}
                onClick={(e) => save(e, true)}>
                🎲 New photo
              </button>
            </div>
            <p className="text-muted-2 small mt-2 mb-0">{email}</p>
          </div>

          <div className="col-md-8">
            <form onSubmit={(e) => save(e)} className="card border-0 shadow-sm p-3">
              {saved && <div className="alert alert-success py-2">Profile saved! 🐶</div>}
              <div className="row g-3">
                <div className="col-sm-6">
                  <label className="form-label">Name</label>
                  <input className="form-control" value={form.name} onChange={(e) => update("name", e.target.value)} required />
                </div>
                <div className="col-sm-6">
                  <label className="form-label">Breed</label>
                  <input className="form-control" value={form.breed} onChange={(e) => update("breed", e.target.value)} />
                </div>
                <div className="col-4">
                  <label className="form-label">Age</label>
                  <input type="number" min={0} max={30} className="form-control" value={form.age}
                    onChange={(e) => update("age", Number(e.target.value))} />
                </div>
                <div className="col-8">
                  <label className="form-label">Gender</label>
                  <select className="form-select" value={form.gender} onChange={(e) => update("gender", e.target.value)}>
                    <option value="unknown">Prefer not to say</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                </div>
                <div className="col-12">
                  <label className="form-label">City</label>
                  <input className="form-control" value={form.city} onChange={(e) => update("city", e.target.value)} />
                </div>
                <div className="col-12">
                  <label className="form-label">Bio</label>
                  <textarea className="form-control" rows={3} maxLength={240} value={form.bio}
                    onChange={(e) => update("bio", e.target.value)} />
                </div>
              </div>
              <button className="btn btn-tindog mt-3 align-self-start px-4" disabled={busy}>
                {busy ? "Saving…" : "Save profile"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
