import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, type MatchSummary } from "../api";

export function Matches() {
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.matches().then((r) => setMatches(r.matches)).finally(() => setLoading(false));
  }, []);

  return (
    <div className="app-shell py-4">
      <div className="container" style={{ maxWidth: 640 }}>
        <h1 className="h4 fw-bold mb-4">Your matches</h1>

        {loading ? (
          <div className="text-center py-5"><div className="spinner-border text-danger" role="status" /></div>
        ) : matches.length === 0 ? (
          <div className="empty-state">
            <div className="fs-1 mb-2">💔</div>
            <h2 className="h5">No matches yet</h2>
            <p>Head to Discover and start swiping to meet some good boys and girls.</p>
            <Link to="/discover" className="btn btn-tindog">Start swiping</Link>
          </div>
        ) : (
          <div className="d-flex flex-column gap-3">
            {matches.map((m) => (
              <Link to={`/matches/${m.id}`} className="match-row" key={m.id}>
                <img src={m.dog.photo} alt={m.dog.name} />
                <div className="flex-grow-1">
                  <div className="fw-bold">{m.dog.name} <span className="text-muted-2 fw-normal small">· {m.dog.breed}</span></div>
                  <div className="text-muted-2 small text-truncate" style={{ maxWidth: 380 }}>
                    {m.lastMessage ?? "Say hello 👋"}
                  </div>
                </div>
                <span className="text-muted-2" aria-hidden="true">›</span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
