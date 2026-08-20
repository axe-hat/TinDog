import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, type Dog } from "../api";
import { SwipeCard } from "../components/SwipeCard";
import { MatchModal } from "../components/MatchModal";
import { useAuth } from "../auth/AuthContext";

export function Discover() {
  const { dog: myDog } = useAuth();
  const [deck, setDeck] = useState<Dog[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [match, setMatch] = useState<{ name: string; photo: string; id?: number } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.discover();
      setDeck(r.dogs);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const top = deck[deck.length - 1];

  const decide = useCallback(async (liked: boolean) => {
    if (!top || busy) return;
    setBusy(true);
    const target = top;
    setDeck((d) => d.slice(0, -1)); // pop optimistically
    try {
      const res = await api.swipe(target.id, liked);
      if (res.matched && res.dog) {
        // Fetch the match id so the modal can deep-link into chat.
        const list = await api.matches();
        const m = list.matches.find((x) => x.dog.id === res.dog!.id);
        setMatch({ name: res.dog.name, photo: res.dog.photo, id: m?.id });
      }
    } finally {
      setBusy(false);
    }
  }, [top, busy]);

  // Keyboard: ← pass, → like
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (match) return;
      if (e.key === "ArrowRight") decide(true);
      if (e.key === "ArrowLeft") decide(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decide, match]);

  return (
    <div className="app-shell py-4">
      <div className="container">
        <h1 className="h4 fw-bold text-center mb-1">Discover</h1>
        <p className="text-center text-muted-2 mb-4">Drag the card or use the buttons · ← pass / like →</p>

        {loading ? (
          <div className="text-center py-5"><div className="spinner-border text-danger" role="status" /></div>
        ) : deck.length === 0 ? (
          <div className="empty-state">
            <div className="fs-1 mb-2">🐾</div>
            <h2 className="h5">You've seen every dog in town!</h2>
            <p>Check back later for new pups, or see who you already matched with.</p>
            <div className="d-flex gap-2 justify-content-center">
              <button className="btn btn-outline-danger rounded-pill" onClick={load}>Refresh</button>
              <Link to="/matches" className="btn btn-tindog">View matches</Link>
            </div>
          </div>
        ) : (
          <>
            <div className="deck">
              {deck.slice(-3).map((d, i, arr) => (
                <SwipeCard key={d.id} dog={d} interactive={i === arr.length - 1} onDecision={decide} />
              ))}
            </div>
            <div className="deck-actions">
              <button className="round-btn pass" aria-label="Pass" onClick={() => decide(false)} disabled={busy}>✕</button>
              <button className="round-btn like" aria-label="Like" onClick={() => decide(true)} disabled={busy}>♥</button>
            </div>
          </>
        )}
      </div>

      {match && myDog && (
        <MatchModal
          myPhoto={myDog.photo}
          theirPhoto={match.photo}
          theirName={match.name}
          matchId={match.id}
          onClose={() => setMatch(null)}
        />
      )}
    </div>
  );
}
