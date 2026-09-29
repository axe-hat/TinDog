import { useState } from "react";
import { Link } from "react-router";
import type { PlanId } from "@tindog/shared";
import { useAuth } from "../auth/AuthContext";
import { api } from "../lib/api";
import { errorMessage } from "../lib/forms";
import { PricingCards } from "../components/PricingCards";
import { toast } from "../components/Toaster";

export default function Plans() {
  const { me, setMe } = useAuth();
  const [busy, setBusy] = useState<PlanId | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(plan: PlanId) {
    setBusy(plan);
    setError(null);
    try {
      setMe(await api.changePlan(plan));
      toast("Plan updated 🎉");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  const u = me?.usage;
  return (
    <main className="app-shell py-5">
      <div className="container">
        <div className="text-center mb-5">
          <h1 className="display-6 fw-bold">A Plan for Every Dog's Needs</h1>
          <p className="text-muted-2">Simple and affordable price plans for you and your dog.</p>
          {me && u && (
            <p className="usage-line">
              Today: <strong>{u.matchesToday}</strong>{u.matchesPerDay != null && ` / ${u.matchesPerDay}`} new matches ·{" "}
              <strong>{u.messagesToday}</strong>{u.messagesPerDay != null && ` / ${u.messagesPerDay}`} messages
            </p>
          )}
          {me && <p className="small text-muted-2">Demo mode: switching plans is instant and no payment is taken.</p>}
          {error && <div className="alert alert-danger d-inline-block">{error}</div>}
        </div>
        <PricingCards current={me?.plan} onChoose={me ? choose : undefined} busy={busy} />
        {!me && (
          <p className="text-center mt-4">
            <Link to="/signup" className="text-danger fw-semibold">Create a free account</Link> to get started.
          </p>
        )}
      </div>
    </main>
  );
}
