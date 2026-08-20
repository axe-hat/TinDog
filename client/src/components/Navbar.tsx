import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export function Navbar() {
  const { isAuthed, dog, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    setOpen(false);
    navigate("/");
  }

  return (
    <nav className="tindog-nav">
      <div className="container d-flex align-items-center justify-content-between py-2">
        <Link to="/" className="logo" onClick={() => setOpen(false)}>
          <span className="paw" aria-hidden="true">🐾</span> TinDog
        </Link>

        <button
          className="btn d-md-none border-0 fs-3 p-0"
          aria-label="Toggle menu"
          onClick={() => setOpen((o) => !o)}
        >
          ☰
        </button>

        <div className={`gap-2 align-items-md-center ${open ? "d-flex flex-column mt-2 w-100" : "d-none d-md-flex"}`}>
          {!isAuthed ? (
            <>
              <a href="/#features" className="nav-link-t" onClick={() => setOpen(false)}>Features</a>
              <a href="/#pricing" className="nav-link-t" onClick={() => setOpen(false)}>Pricing</a>
              <Link to="/login" className="nav-link-t" onClick={() => setOpen(false)}>Log in</Link>
              <Link to="/signup" className="btn btn-tindog" onClick={() => setOpen(false)}>Join free</Link>
            </>
          ) : (
            <>
              <NavLink to="/discover" className="nav-link-t" onClick={() => setOpen(false)}>Discover</NavLink>
              <NavLink to="/matches" className="nav-link-t" onClick={() => setOpen(false)}>Matches</NavLink>
              <NavLink to="/profile" className="nav-link-t d-inline-flex align-items-center gap-2" onClick={() => setOpen(false)}>
                {dog?.photo && <img src={dog.photo} alt="" width={28} height={28} style={{ borderRadius: "50%" }} />}
                {dog?.name ?? "Profile"}
              </NavLink>
              <button className="btn btn-outline-secondary btn-sm rounded-pill" onClick={handleLogout}>Log out</button>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}
