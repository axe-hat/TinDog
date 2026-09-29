import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import type { MatchSummary, PublicDog } from "@tindog/shared";
import { api, type DiscoverFilters } from "../lib/api";
import { keys } from "../lib/queryClient";
import { useAuth } from "../auth/AuthContext";
import { SwipeCard } from "../components/SwipeCard";
import { MatchModal } from "../components/MatchModal";
import { QuotaNotice } from "../components/QuotaNotice";
import { Spinner } from "../components/Spinner";
import { useGeolocation } from "../hooks/useGeolocation";

const RADII = [0, 10, 50, 250, 1000];

export default function Discover() {
  const { me, reloadMe } = useAuth();
  const [filters, setFilters] = useState<DiscoverFilters>({});
  const [decided, setDecided] = useState<Set<number>>(new Set());
  const [match, setMatch] = useState<MatchSummary | null>(null);
  const [swipeError, setSwipeError] = useState<unknown>(null);
  const geo = useGeolocation();

  const query = useInfiniteQuery({
    queryKey: keys.discover(filters),
    queryFn: ({ pageParam }) => api.discover(filters, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    staleTime: Infinity, // the deck only changes when we act on it
  });

  const deck: PublicDog[] = useMemo(
    () => (query.data?.pages.flatMap((p) => p.dogs) ?? []).filter((d) => !decided.has(d.id)),
    [query.data, decided],
  );
  const top = deck[0];

  // Prefetch the next page before the deck runs dry.
  useEffect(() => {
    if (deck.length < 5 && query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
  }, [deck.length, query]);

  const decide = useCallback(
    async (liked: boolean) => {
      if (!top) return;
      const target = top;
      setSwipeError(null);
      setDecided((s) => new Set(s).add(target.id)); // optimistic
      try {
        const res = await api.swipe(target.id, liked);
        if (res.match) {
          setMatch(res.match);
          void reloadMe(); // refresh the daily usage counters
        }
      } catch (err) {
        // Put the card back so nothing is lost (e.g. the daily match quota).
        setDecided((s) => {
          const next = new Set(s);
          next.delete(target.id);
          return next;
        });
        setSwipeError(err);
      }
    },
    [top, reloadMe],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (match || (e.target as HTMLElement).closest("input,select,textarea")) return;
      if (e.key === "ArrowRight") void decide(true);
      if (e.key === "ArrowLeft") void decide(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decide, match]);

  function setFilter(patch: Partial<DiscoverFilters>) {
    setFilters((f) => {
      const next = { ...f, ...patch };
      (Object.keys(next) as Array<keyof DiscoverFilters>).forEach((k) => next[k] == null && delete next[k]);
      return next;
    });
    setDecided(new Set());
  }

  const needsLocation = !me?.dog.location;
  const u = me?.usage;

  return (
    <main className="app-shell py-4">
      <div className="container">
        <h1 className="h4 fw-bold text-center mb-1">Discover</h1>
        <p className="text-center text-muted-2 mb-3">Drag the card or use the buttons · ← pass / like →</p>

        <div className="filters mx-auto mb-3">
          <select className="form-select form-select-sm" aria-label="Distance" value={filters.radiusKm ?? 0}
            onChange={(e) => setFilter({ radiusKm: Number(e.target.value) || undefined })} disabled={needsLocation}>
            {RADII.map((r) => <option key={r} value={r}>{r ? `Within ${r} km` : "Any distance"}</option>)}
          </select>
          <select className="form-select form-select-sm" aria-label="Gender" value={filters.gender ?? ""}
            onChange={(e) => setFilter({ gender: (e.target.value || undefined) as DiscoverFilters["gender"] })}>
            <option value="">Any gender</option>
            <option value="female">Girls</option>
            <option value="male">Boys</option>
          </select>
          <select className="form-select form-select-sm" aria-label="Age" value={filters.maxAge ?? ""}
            onChange={(e) => setFilter(e.target.value ? { minAge: 0, maxAge: Number(e.target.value) } : { minAge: undefined, maxAge: undefined })}>
            <option value="">Any age</option>
            <option value="2">Puppies (≤ 2)</option>
            <option value="6">Up to 6</option>
            <option value="10">Up to 10</option>
          </select>
        </div>

        {needsLocation && (
          <p className="text-center small">
            <button className="btn btn-link btn-sm p-0 text-danger" onClick={() => void geo.share()} disabled={geo.busy}>
              {geo.busy ? "Locating…" : "📍 Share your location"}
            </button>{" "}
            to see distances and filter by radius. {geo.error && <span className="text-danger">{geo.error}</span>}
          </p>
        )}
        {u?.matchesPerDay != null && (
          <p className="text-center small text-muted-2">
            {Math.max(0, u.matchesPerDay - u.matchesToday)} of {u.matchesPerDay} new matches left today
          </p>
        )}

        <div className="mx-auto" style={{ maxWidth: 520 }}><QuotaNotice error={swipeError} /></div>

        {query.isPending ? (
          <Spinner />
        ) : query.isError ? (
          <div className="empty-state">
            <p>Couldn't load dogs right now.</p>
            <button className="btn btn-outline-danger rounded-pill" onClick={() => void query.refetch()}>Try again</button>
          </div>
        ) : !top ? (
          query.isFetchingNextPage ? <Spinner /> : (
            <div className="empty-state">
              <div className="fs-1 mb-2">🐾</div>
              <h2 className="h5">You've seen every dog here!</h2>
              <p>Widen your filters, check back later for new pups, or see who you already matched with.</p>
              <div className="d-flex gap-2 justify-content-center">
                <button className="btn btn-outline-danger rounded-pill" onClick={() => { setDecided(new Set()); void query.refetch(); }}>Refresh</button>
                <Link to="/matches" className="btn btn-tindog">View matches</Link>
              </div>
            </div>
          )
        ) : (
          <>
            <div className="deck">
              {deck.slice(0, 3).reverse().map((d) => (
                <SwipeCard key={d.id} dog={d} interactive={d.id === top.id} onDecision={decide} />
              ))}
            </div>
            <div className="deck-actions">
              <button className="round-btn pass" aria-label={`Pass on ${top.name}`} onClick={() => void decide(false)}>✕</button>
              <button className="round-btn like" aria-label={`Like ${top.name}`} onClick={() => void decide(true)}>♥</button>
            </div>
          </>
        )}
      </div>

      {match && me && (
        <MatchModal myPhoto={me.dog.photoUrl} theirPhoto={match.dog.photoUrl} theirName={match.dog.name} matchId={match.id}
          onClose={() => setMatch(null)} />
      )}
    </main>
  );
}
