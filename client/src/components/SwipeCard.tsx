import { useRef, useState, type PointerEvent } from "react";
import type { Dog } from "../api";

interface Props {
  dog: Dog;
  onDecision: (liked: boolean) => void;
  interactive: boolean;
}

// A single draggable profile card. Dragging past a threshold (or the parent's
// button actions) triggers a like/pass with a fling animation.
export function SwipeCard({ dog, onDecision, interactive }: Props) {
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const [leaving, setLeaving] = useState<null | "like" | "nope">(null);
  const start = useRef<{ x: number; y: number } | null>(null);

  function onPointerDown(e: PointerEvent) {
    if (!interactive || leaving) return;
    start.current = { x: e.clientX, y: e.clientY };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: PointerEvent) {
    if (!start.current) return;
    setDrag({ x: e.clientX - start.current.x, y: e.clientY - start.current.y });
  }
  function onPointerUp() {
    if (!start.current) return;
    start.current = null;
    const threshold = 110;
    if (drag.x > threshold) return fling("like");
    if (drag.x < -threshold) return fling("nope");
    setDrag({ x: 0, y: 0 });
  }

  function fling(dir: "like" | "nope") {
    setLeaving(dir);
    setDrag({ x: dir === "like" ? 600 : -600, y: drag.y });
    window.setTimeout(() => onDecision(dir === "like"), 260);
  }

  const rotate = drag.x / 18;
  const likeOpacity = Math.min(1, Math.max(0, drag.x / 110));
  const nopeOpacity = Math.min(1, Math.max(0, -drag.x / 110));

  return (
    <div
      className="swipe-card"
      style={{
        transform: `translate(${drag.x}px, ${drag.y}px) rotate(${rotate}deg)`,
        transition: start.current ? "none" : "transform 0.26s ease",
        cursor: interactive ? "grab" : "default",
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
    >
      <img className="photo" src={dog.photo} alt={`${dog.name}, a ${dog.breed}`} draggable={false} />
      <div className="stamp like" style={{ opacity: likeOpacity }}>Like</div>
      <div className="stamp nope" style={{ opacity: nopeOpacity }}>Nope</div>
      <div className="overlay">
        <div className="dog-name">{dog.name}{dog.age ? `, ${dog.age}` : ""}</div>
        <div className="dog-meta">{dog.breed}{dog.city ? ` · ${dog.city}` : ""}</div>
        {dog.bio && <div className="dog-bio">{dog.bio}</div>}
      </div>
    </div>
  );
}
