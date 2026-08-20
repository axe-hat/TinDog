import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, type Plan } from "../api";
import { PhoneMock, PRESS } from "../components/Graphics";
import { Footer } from "../components/Footer";
import { useAuth } from "../auth/AuthContext";

const FEATURES = [
  { icon: "✅", title: "Easy to use.", text: "So easy to use, even your dog could do it. Swipe, match, and start woofing in seconds." },
  { icon: "🎓", title: "Elite Clientele.", text: "We have all the dogs, the greatest dogs. Purebreds, mutts and everything in between." },
  { icon: "💘", title: "Guaranteed to work.", text: "Find the love of your dog's life or your money back. No fetch, no fee." },
];

export function Landing() {
  const { isAuthed } = useAuth();
  const [plans, setPlans] = useState<Plan[]>([]);

  useEffect(() => {
    api.plans().then((r) => setPlans(r.plans)).catch(() => setPlans([]));
  }, []);

  return (
    <>
      {/* ===== Hero ===== */}
      <header className="hero gradient-background">
        <div className="container py-5">
          <div className="row align-items-center g-5 py-4 flex-lg-row-reverse">
            <div className="col-lg-6 text-center">
              <PhoneMock />
            </div>
            <div className="col-lg-6">
              <h1 className="display-4 mb-3">Meet new and interesting dogs nearby.</h1>
              <p className="lead mb-4">
                TinDog is the #1 dating app for dogs. Create a profile for your best friend,
                swipe through pups nearby, and match with their perfect playdate.
              </p>
              <div className="d-flex flex-wrap gap-2 justify-content-center justify-content-lg-start">
                <Link to={isAuthed ? "/discover" : "/signup"} className="btn btn-light btn-lg rounded-pill px-4 fw-semibold text-danger">
                  {isAuthed ? "Start swiping" : "Get started — it's free"}
                </Link>
                <a href="#features" className="btn btn-ghost btn-lg">See how it works</a>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* ===== Features ===== */}
      <section id="features" className="py-5">
        <div className="container py-4">
          <div className="text-center mb-5">
            <h2 className="fw-bold">Why dogs love TinDog</h2>
            <p className="text-muted-2">Everything a modern pup needs to find their pack.</p>
          </div>
          <div className="row g-4">
            {FEATURES.map((f) => (
              <div className="col-md-4" key={f.title}>
                <div className="feature-card">
                  <div className="feature-icon fs-3">{f.icon}</div>
                  <h3 className="fs-4 fw-bold">{f.title}</h3>
                  <p className="text-muted-2 mb-0">{f.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ===== Testimonial + Press ===== */}
      <section id="testimonial" className="testimonial py-5">
        <div className="container py-4 text-center">
          <div className="fs-1 mb-3">🐕</div>
          <h2 className="quote col-lg-9 mx-auto">
            "I no longer have to sniff other dogs for love. I've found the hottest Corgi on TinDog. Woof."
          </h2>
          <img className="profile-img mt-4" src="/favicon.svg" alt="Pebbles, a satisfied TinDog user" />
          <p className="lead mt-2 mb-5">Pebbles, New York</p>

          <p className="text-muted-2 text-uppercase small fw-semibold mb-3">As featured in</p>
          <div className="row justify-content-center align-items-center g-4 text-secondary">
            {PRESS.map((logo, i) => (
              <div className="col-6 col-md-3 d-flex justify-content-center" key={i}>{logo}</div>
            ))}
          </div>
        </div>
      </section>

      {/* ===== Pricing ===== */}
      <section id="pricing" className="py-5">
        <div className="container py-4">
          <div className="text-center mb-5">
            <h2 className="display-6 fw-bold">A Plan for Every Dog's Needs</h2>
            <p className="text-muted-2">Simple and affordable price plans for you and your dog.</p>
          </div>
          <div className="row g-4 justify-content-center">
            {plans.map((p) => (
              <div className="col-md-4" key={p.id}>
                <div className={`price-card ${p.featured ? "featured" : ""}`}>
                  <div className="price-head text-center">
                    {p.name}{p.featured && <span className="badge bg-light text-danger ms-2">Popular</span>}
                  </div>
                  <div className="p-4 text-center">
                    <div className="price-amount">
                      ${p.price}<span className="fs-6 text-muted-2 fw-normal">/{p.period}</span>
                    </div>
                    <ul className="list-unstyled my-4">
                      {p.features.map((f) => (
                        <li className="mb-2" key={f}>✓ {f}</li>
                      ))}
                    </ul>
                    <Link to="/signup" className={`btn w-100 rounded-pill ${p.featured ? "btn-tindog" : "btn-outline-dark"}`}>
                      {p.cta}
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <Footer />
    </>
  );
}
