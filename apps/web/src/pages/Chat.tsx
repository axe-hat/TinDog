import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useInfiniteQuery, type InfiniteData } from "@tanstack/react-query";
import type { ChatMessage, ThreadResponse } from "@tindog/shared";
import { api } from "../lib/api";
import { keys, queryClient } from "../lib/queryClient";
import { useAuth } from "../auth/AuthContext";
import { useSocket } from "../hooks/RealtimeContext";
import { mergeMessage } from "../hooks/useRealtime";
import { QuotaNotice } from "../components/QuotaNotice";
import { Spinner } from "../components/Spinner";
import { uuid } from "../lib/uuid";

type Pending = ChatMessage & { failed?: boolean };

export default function Chat() {
  const matchId = Number(useParams().id);
  const { me, reloadMe } = useAuth();
  const socket = useSocket();
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [sendError, setSendError] = useState<unknown>(null);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const lastTypingSent = useRef(0);

  const query = useInfiniteQuery({
    queryKey: keys.thread(matchId),
    queryFn: ({ pageParam }) => api.thread(matchId, pageParam),
    initialPageParam: undefined as number | undefined,
    // Older pages are fetched with ?before=<oldest id we have>.
    getNextPageParam: (last) => (last.hasMore ? last.messages[0]?.id : undefined),
    enabled: Number.isSafeInteger(matchId),
  });

  const first = query.data?.pages[0];
  const messages: Pending[] = query.data ? [...query.data.pages].reverse().flatMap((p) => p.messages) : [];

  // Keep the view pinned to the newest message unless the user scrolled up.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages.length, partnerTyping]);

  useEffect(() => {
    if (!socket) return;
    let timer: number | undefined;
    const onTyping = (p: { matchId: number }) => {
      if (p.matchId !== matchId) return;
      setPartnerTyping(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setPartnerTyping(false), 3000);
    };
    const onMessage = (m: ChatMessage) => m.matchId === matchId && m.senderId !== first?.myDogId && setPartnerTyping(false);
    socket.on("typing", onTyping);
    socket.on("message:new", onMessage);
    return () => {
      window.clearTimeout(timer);
      socket.off("typing", onTyping);
      socket.off("message:new", onMessage);
    };
  }, [socket, matchId, first?.myDogId]);

  function onScroll() {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (el.scrollTop < 40 && query.hasNextPage && !query.isFetchingNextPage) {
      const prevHeight = el.scrollHeight;
      void query.fetchNextPage().then(() => {
        // Preserve the reading position when older messages are prepended.
        requestAnimationFrame(() => (el.scrollTop = el.scrollHeight - prevHeight + el.scrollTop));
      });
    }
  }

  function onType(value: string) {
    setText(value);
    const now = Date.now();
    if (socket && value && now - lastTypingSent.current > 2000) {
      lastTypingSent.current = now;
      socket.emit("typing", { matchId });
    }
  }

  const patchThread = (fn: (d: InfiniteData<ThreadResponse> | undefined) => InfiniteData<ThreadResponse> | undefined) =>
    queryClient.setQueryData<InfiniteData<ThreadResponse>>(keys.thread(matchId), fn);

  async function send(body: string, clientId = uuid()) {
    setSendError(null);
    stickToBottom.current = true;
    // Optimistic bubble; the server echo (same clientId) replaces it in place.
    const optimistic: Pending = { id: -Date.now(), matchId, senderId: first?.myDogId ?? -1, body, clientId, createdAt: new Date().toISOString() };
    patchThread((d) => mergeMessage(d, optimistic));
    try {
      const { message } = await api.sendMessage(matchId, body, clientId);
      patchThread((d) => mergeMessage(d, message));
      if (me?.usage.messagesPerDay != null) void reloadMe();
    } catch (err) {
      setSendError(err);
      patchThread((d) => d && ({
        ...d,
        pages: d.pages.map((p) => ({ ...p, messages: p.messages.map((m) => (m.clientId === clientId ? { ...m, failed: true } : m)) })),
      }));
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setText("");
    void send(body);
  }

  function retry(m: Pending) {
    patchThread((d) => d && ({ ...d, pages: d.pages.map((p) => ({ ...p, messages: p.messages.filter((x) => x.clientId !== m.clientId) })) }));
    void send(m.body, m.clientId ?? undefined); // same clientId: the server de-duplicates
  }

  async function unmatch() {
    if (!window.confirm(`Unmatch ${first?.match.dog.name}? The conversation will be deleted.`)) return;
    await api.unmatch(matchId);
    void queryClient.invalidateQueries({ queryKey: keys.matches });
    navigate("/matches", { replace: true });
  }

  if (query.isError) {
    return (
      <main className="app-shell py-5">
        <div className="container text-center">
          <p>Could not load this conversation.</p>
          <Link to="/matches" className="btn btn-tindog">Back to matches</Link>
        </div>
      </main>
    );
  }

  const partner = first?.match.dog;
  return (
    <main className="app-shell py-4">
      <div className="container chat-wrap">
        <div className="chat-header mb-3">
          <Link to="/matches" className="btn btn-sm btn-light rounded-circle" aria-label="Back to matches">←</Link>
          {partner && <img src={partner.photoUrl} alt="" />}
          <div className="flex-grow-1">
            <div className="fw-bold">{partner?.name ?? "Chat"}</div>
            {partner && <div className="small text-muted-2">{partner.breed}{partner.city && ` · ${partner.city}`}</div>}
          </div>
          {partner && <button className="btn btn-sm btn-outline-secondary rounded-pill" onClick={() => void unmatch()}>Unmatch</button>}
        </div>

        <div className="chat-scroll" ref={scrollRef} onScroll={onScroll} aria-live="polite">
          {query.isPending ? (
            <Spinner />
          ) : (
            <>
              {query.isFetchingNextPage && <div className="text-center small text-muted-2 mb-2">Loading earlier messages…</div>}
              {messages.map((m) => {
                const mine = m.senderId === first?.myDogId;
                return (
                  <div key={m.clientId ?? m.id} className={`bubble ${mine ? "me" : "them"} ${m.id < 0 ? "pending" : ""} ${m.failed ? "failed" : ""}`}>
                    {m.body}
                    {m.failed && (
                      <button className="btn btn-link btn-sm p-0 ms-2 text-white fw-semibold" onClick={() => retry(m)}>Retry</button>
                    )}
                  </div>
                );
              })}
              {partnerTyping && <div className="bubble them typing" aria-label={`${partner?.name} is typing`}><span /><span /><span /></div>}
            </>
          )}
        </div>

        <div className="mt-3"><QuotaNotice error={sendError} /></div>
        <form onSubmit={onSubmit} className="d-flex gap-2 mt-2">
          <input className="form-control rounded-pill" placeholder="Type a message…" value={text} maxLength={2000}
            onChange={(e) => onType(e.target.value)} aria-label="Message" />
          <button className="btn btn-tindog rounded-pill px-4" disabled={!text.trim()}>Send</button>
        </form>
      </div>
    </main>
  );
}
