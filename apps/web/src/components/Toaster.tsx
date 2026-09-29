import { useEffect, useState } from "react";
import { Link } from "react-router";

// Tiny global toast queue - no library needed.
interface Toast {
  id: number;
  text: string;
  href?: string;
}

let push: ((t: Toast) => void) | null = null;
let nextId = 1;

export function toast(text: string, href?: string) {
  push?.({ id: nextId++, text, href });
}

export function Toaster() {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    push = (t) => {
      setItems((xs) => [...xs, t]);
      window.setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== t.id)), 5000);
    };
    return () => {
      push = null;
    };
  }, []);
  return (
    <div className="toaster" role="status" aria-live="polite">
      {items.map((t) =>
        t.href ? (
          <Link key={t.id} to={t.href} className="toast-item">{t.text}</Link>
        ) : (
          <div key={t.id} className="toast-item">{t.text}</div>
        ),
      )}
    </div>
  );
}
