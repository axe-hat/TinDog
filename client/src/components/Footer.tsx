import { Link } from "react-router-dom";

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer id="contact" className="tindog-footer gradient-background">
      <div className="container">
        <div className="row py-5">
          <div className="col-md-4 mb-4">
            <div className="logo text-white fs-3 fw-bold mb-2">🐾 TinDog</div>
            <p className="mb-1" style={{ maxWidth: 320, opacity: 0.9 }}>
              The dating app for dogs. Meet new and interesting dogs nearby, swipe, match and set up the perfect playdate.
            </p>
            <small style={{ opacity: 0.8 }}>&copy; {year} TinDog. Made with 🦴 and a lot of tail wags.</small>
          </div>
          <div className="col-6 col-md-2 mb-4">
            <h6 className="text-white">Product</h6>
            <ul className="nav flex-column">
              <li className="nav-item mb-1"><a href="/#features">Features</a></li>
              <li className="nav-item mb-1"><a href="/#testimonial">Reviews</a></li>
              <li className="nav-item mb-1"><a href="/#pricing">Pricing</a></li>
            </ul>
          </div>
          <div className="col-6 col-md-2 mb-4">
            <h6 className="text-white">Account</h6>
            <ul className="nav flex-column">
              <li className="nav-item mb-1"><Link to="/signup">Sign up</Link></li>
              <li className="nav-item mb-1"><Link to="/login">Log in</Link></li>
              <li className="nav-item mb-1"><Link to="/discover">Discover</Link></li>
            </ul>
          </div>
          <div className="col-md-4 mb-4">
            <h6 className="text-white">Stay in the pack</h6>
            <p style={{ opacity: 0.9 }}>A fun full-stack demo project — no real dogs were swiped in the making of this app.</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
