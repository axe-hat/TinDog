import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { api, type Message } from "../api";

export function Chat() {
  const { id } = useParams();
  const matchId = Number(id);
  const [messages, setMessages] = useState<Message[]>([]);
  const [myDogId, setMyDogId] = useState<number>(-1);
  const [partner, setPartner] = useState<{ name: string; photo: string } | null>(null);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api
      .thread(matchId)
      .then((r) => {
        setMessages(r.messages);
        setMyDogId(r.myDogId);
        setPartner({ name: r.match.dog.name, photo: r.match.dog.photo });
      })
      .catch(() => setError("Could not load this conversation."))
      .finally(() => setLoading(false));
  }, [matchId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  async function onSend(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    setText("");
    try {
      const r = await api.sendMessage(matchId, body);
      setMessages(r.messages);
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <div className="app-shell py-5">
        <div className="container text-center">
          <p>{error}</p>
          <Link to="/matches" className="btn btn-tindog">Back to matches</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell py-4">
      <div className="container chat-wrap">
        <div className="chat-header mb-3">
          <Link to="/matches" className="btn btn-sm btn-light rounded-circle" aria-label="Back">←</Link>
          {partner && <img src={partner.photo} alt={partner.name} />}
          <div className="fw-bold">{partner?.name ?? "Chat"}</div>
        </div>

        <div className="chat-scroll" ref={scrollRef}>
          {loading ? (
            <div className="text-center py-5"><div className="spinner-border text-danger" role="status" /></div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={`bubble ${m.sender_id === myDogId ? "me" : "them"}`}>{m.body}</div>
            ))
          )}
        </div>

        <form onSubmit={onSend} className="d-flex gap-2 mt-3">
          <input
            className="form-control rounded-pill"
            placeholder="Type a message…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label="Message"
          />
          <button className="btn btn-tindog rounded-pill px-4" disabled={busy || !text.trim()}>Send</button>
        </form>
      </div>
    </div>
  );
}
