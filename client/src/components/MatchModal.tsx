import { Link } from "react-router-dom";

interface Props {
  myPhoto: string;
  theirPhoto: string;
  theirName: string;
  matchId?: number;
  onClose: () => void;
}

export function MatchModal({ myPhoto, theirPhoto, theirName, matchId, onClose }: Props) {
  return (
    <div className="match-backdrop" onClick={onClose}>
      <div className="match-card pop" onClick={(e) => e.stopPropagation()}>
        <div className="match-title">It's a match!</div>
        <p className="mb-0" style={{ opacity: 0.9 }}>You and {theirName} liked each other.</p>
        <div className="match-photos">
          <img src={myPhoto} alt="You" />
          <img src={theirPhoto} alt={theirName} />
        </div>
        <div className="d-grid gap-2 col-9 mx-auto">
          {matchId ? (
            <Link to={`/matches/${matchId}`} className="btn btn-light rounded-pill fw-semibold text-danger">
              Send a message
            </Link>
          ) : (
            <Link to="/matches" className="btn btn-light rounded-pill fw-semibold text-danger">View matches</Link>
          )}
          <button className="btn btn-ghost" onClick={onClose}>Keep swiping</button>
        </div>
      </div>
    </div>
  );
}
