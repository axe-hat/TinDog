import { Link } from "react-router";
import { PLANS, type PlanId } from "@tindog/shared/plans";

interface Props {
  current?: PlanId;
  onChoose?: (plan: PlanId) => void;
  busy?: PlanId | null;
}

/** Pricing tiers from the shared catalogue - the same object the API enforces. */
export function PricingCards({ current, onChoose, busy }: Props) {
  return (
    <div className="row g-4 justify-content-center">
      {PLANS.map((p) => {
        const isCurrent = current === p.id;
        return (
          <div className="col-md-4" key={p.id}>
            <div className={`price-card ${p.featured ? "featured" : ""}`}>
              <div className="price-head text-center">
                {p.name}
                {p.featured && <span className="badge bg-light text-danger ms-2">Popular</span>}
              </div>
              <div className="p-4 text-center">
                <div className="price-amount">
                  ${p.priceMonthly}
                  <span className="fs-6 text-muted-2 fw-normal">/mo</span>
                </div>
                <ul className="list-unstyled my-4">
                  {p.features.map((f) => (
                    <li className="mb-2" key={f}>✓ {f}</li>
                  ))}
                </ul>
                {onChoose ? (
                  <button
                    className={`btn w-100 rounded-pill ${p.featured ? "btn-tindog" : "btn-outline-dark"}`}
                    disabled={isCurrent || busy != null}
                    onClick={() => onChoose(p.id)}
                  >
                    {isCurrent ? "Current plan" : busy === p.id ? "Switching…" : `Switch to ${p.name}`}
                  </button>
                ) : (
                  <Link to="/signup" className={`btn w-100 rounded-pill ${p.featured ? "btn-tindog" : "btn-outline-dark"}`}>
                    {p.cta}
                  </Link>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
