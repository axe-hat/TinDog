import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router";
import { getPlan } from "@tindog/shared/plans";
import { useAuth } from "../auth/AuthContext";

export function Navbar() {
  const { me, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const close = () => setOpen(false);

  async function handleLogout() {
    close();
    await logout();
    navigate("/");
  }

  return (
    <nav className="tindog-nav" aria-label="Main">
      <div className="container d-flex align-items-center justify-content-between py-2 flex-wrap">
        <Link to="/" className="logo" onClick={close}>
          <span className="paw" aria-hidden="true">🐾</span> TinDog
        </Link>

        <button className="btn d-md-none border-0 fs-3 p-0" aria-label="Toggle menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          ☰
        </button>

        <div className={`gap-2 align-items-md-center ${open ? "d-flex flex-column mt-2 w-100" : "d-none d-md-flex"}`}>
          {!me ? (
            <>
              <a href="/#features" className="nav-link-t" onClick={close}>Features</a>
              <Link to="/plans" className="nav-link-t" onClick={close}>Pricing</Link>
              <Link to="/login" className="nav-link-t" onClick={close}>Log in</Link>
              <Link to="/signup" className="btn btn-tindog" onClick={close}>Join free</Link>
            </>
          ) : (
            <>
              <NavLink to="/discover" className="nav-link-t" onClick={close}>Discover</NavLink>
              <NavLink to="/matches" className="nav-link-t" onClick={close}>Matches</NavLink>
              <NavLink to="/plans" className="nav-link-t" onClick={close}>
                <span className="plan-pill">{getPlan(me.plan).name}</span>
              </NavLink>
              <NavLink to="/profile" className="nav-link-t d-inline-flex align-items-center gap-2" onClick={close}>
                <img src={me.dog.photoUrl} alt="" width={28} height={28} className="rounded-circle object-fit-cover" />
                {me.dog.name}
              </NavLink>
              <button className="btn btn-outline-secondary btn-sm rounded-pill" onClick={handleLogout}>Log out</button>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}
