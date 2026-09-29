// Plan catalogue. The landing page renders these and the API enforces the
// limits, so the pricing table and the quota logic can never drift apart.

export type PlanId = "chihuahua" | "labrador" | "mastiff";

export interface Plan {
  id: PlanId;
  name: string;
  priceMonthly: number;
  featured: boolean;
  /** null = unlimited */
  limits: { matchesPerDay: number | null; messagesPerDay: number | null };
  /** Priority listing puts the dog earlier in other dogs' discover decks. */
  priorityListing: boolean;
  features: string[];
  cta: string;
}

export const PLANS: readonly Plan[] = [
  {
    id: "chihuahua",
    name: "Chihuahua",
    priceMonthly: 0,
    featured: false,
    limits: { matchesPerDay: 5, messagesPerDay: 10 },
    priorityListing: false,
    features: ["5 Matches Per Day", "10 Messages Per Day", "Unlimited App Usage"],
    cta: "Sign up for free",
  },
  {
    id: "labrador",
    name: "Labrador",
    priceMonthly: 15,
    featured: false,
    limits: { matchesPerDay: null, messagesPerDay: null },
    priorityListing: false,
    features: ["Unlimited Matches", "Unlimited Messages", "Unlimited App Usage"],
    cta: "Get started",
  },
  {
    id: "mastiff",
    name: "Mastiff",
    priceMonthly: 29,
    featured: true,
    limits: { matchesPerDay: null, messagesPerDay: null },
    priorityListing: true,
    features: ["Priority Listing", "Unlimited Matches & Messages", "Unlimited App Usage"],
    cta: "Go Mastiff",
  },
] as const;

export const PLAN_IDS = PLANS.map((p) => p.id) as [PlanId, ...PlanId[]];

export function getPlan(id: string): Plan {
  return PLANS.find((p) => p.id === id) ?? PLANS[0]!;
}
