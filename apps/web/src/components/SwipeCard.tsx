import { useRef, useState, type PointerEvent } from "react";
import type { PublicDog } from "@tindog/shared";

interface Props {
  dog: PublicDog;
  onDecision: (liked: boolean) => void;
  interactive: boolean;
}

const THRESHOLD = 110;

// One draggable profile card. Dragging past the threshold (or the parent's
// buttons / arrow keys) flings it off-screen and reports the decision.
export function SwipeCard({ dog, onDecision, interactive }: Props) {
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const [leaving, setLeaving] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);

  function onPointerDown(e: PointerEvent) {
    if (!interactive || leaving) return;
    start.current = { x: e.clientX, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: PointerEvent) {
    if (!start.current) return;
    setDrag({ x: e.clientX - start.current.x, y: e.clientY - start.current.y });
  }
  function onPointerUp() {
    if (!start.current) return;
    start.current = null;
    if (drag.x > THRESHOLD) return fling(true);
    if (drag.x < -THRESHOLD) return fling(false);
    setDrag({ x: 0, y: 0 });
  }
  function fling(liked: boolean) {
    setLeaving(true);
    setDrag((d) => ({ x: liked ? 600 : -600, y: d.y }));
    window.setTimeout(() => onDecision(liked), 240);
  }

  const likeOpacity = Math.min(1, Math.max(0, drag.x / THRESHOLD));
  const nopeOpacity = Math.min(1, Math.max(0, -drag.x / THRESHOLD));

  return (
    <div
      className="swipe-card"
      style={{
        transform: `translate(${drag.x}px, ${drag.y}px) rotate(${drag.x / 18}deg)`,
        transition: start.current ? "none" : "transform 0.24s ease",
        cursor: interactive ? "grab" : "default",
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      aria-hidden={!interactive}
    >
      <img className="photo" src={dog.photoUrl} alt={`${dog.name}, a ${dog.breed}`} draggable={false} loading="lazy" />
      <div className="stamp like" style={{ opacity: likeOpacity }}>Like</div>
      <div className="stamp nope" style={{ opacity: nopeOpacity }}>Nope</div>
      <div className="overlay">
        <div className="dog-name">{dog.name}{dog.age ? `, ${dog.age}` : ""}</div>
        <div className="dog-meta">
          {dog.breed}
          {dog.city && ` · ${dog.city}`}
          {dog.distanceKm != null && ` · ${dog.distanceKm} km away`}
        </div>
        {dog.bio && <div className="dog-bio">{dog.bio}</div>}
      </div>
    </div>
  );
}
