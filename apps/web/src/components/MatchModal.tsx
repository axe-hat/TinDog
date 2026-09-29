import { useEffect } from "react";
import { Link } from "react-router";

interface Props {
  myPhoto: string;
  theirPhoto: string;
  theirName: string;
  matchId: number;
  onClose: () => void;
}

export function MatchModal({ myPhoto, theirPhoto, theirName, matchId, onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="match-backdrop" onClick={onClose}>
      <div className="match-card pop" role="dialog" aria-modal="true" aria-labelledby="match-title" onClick={(e) => e.stopPropagation()}>
        <div className="match-title" id="match-title">It's a match!</div>
        <p className="mb-0" style={{ opacity: 0.9 }}>You and {theirName} liked each other.</p>
        <div className="match-photos">
          <img src={myPhoto} alt="Your dog" />
          <img src={theirPhoto} alt={theirName} />
        </div>
        <div className="d-grid gap-2 col-9 mx-auto">
          <Link to={`/matches/${matchId}`} className="btn btn-light rounded-pill fw-semibold text-danger" autoFocus>
            Send a message
          </Link>
          <button className="btn btn-ghost" onClick={onClose}>Keep swiping</button>
        </div>
      </div>
    </div>
  );
}
