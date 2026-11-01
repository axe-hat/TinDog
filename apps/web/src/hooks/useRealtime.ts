import { useEffect, useState } from "react";
import type { InfiniteData } from "@tanstack/react-query";
import type { ChatMessage, MatchSummary, MatchesResponse, ThreadResponse } from "@tindog/shared";
import { useAuth } from "../auth/AuthContext";
import { connectRealtime, type RealtimeSocket } from "../lib/realtime";
import { keys, queryClient } from "../lib/queryClient";
import { toast } from "../components/Toaster";

/** Append a message to a cached thread unless it is already there (by id or clientId). */
export function mergeMessage(data: InfiniteData<ThreadResponse> | undefined, msg: ChatMessage) {
  if (!data) return data;
  const exists = data.pages.some((p) => p.messages.some((m) => m.id === msg.id || (msg.clientId && m.clientId === msg.clientId)));
  if (exists) {
    return {
      ...data,
      pages: data.pages.map((p) => ({
        ...p,
        messages: p.messages.map((m) => (msg.clientId && m.clientId === msg.clientId ? msg : m)),
      })),
    };
  }
  const [first, ...rest] = data.pages;
  if (!first) return data;
  return { ...data, pages: [{ ...first, messages: [...first.messages, msg] }, ...rest] };
}

function bumpMatch(data: InfiniteData<MatchesResponse> | undefined, msg: ChatMessage) {
  if (!data) return data;
  let found: MatchSummary | undefined;
  const pages = data.pages.map((p) => ({
    ...p,
    matches: p.matches.filter((m) => {
      if (m.id !== msg.matchId) return true;
      found = { ...m, lastMessage: msg.body, lastMessageAt: msg.createdAt };
      return false;
    }),
  }));
  if (!found || !pages[0]) return data;
  pages[0].matches.unshift(found);
  return { ...data, pages };
}

/** Drop an unmatched conversation from the cached match list. */
export function removeMatch(data: InfiniteData<MatchesResponse> | undefined, matchId: number) {
  if (!data) return data;
  return { ...data, pages: data.pages.map((p) => ({ ...p, matches: p.matches.filter((m) => m.id !== matchId) })) };
}

/**
 * Connects the realtime socket while logged in and folds server events into
 * the React Query cache, so every screen updates without polling.
 */
export function useRealtime(): RealtimeSocket | null {
  const { me } = useAuth();
  const [socket, setSocket] = useState<RealtimeSocket | null>(null);

  useEffect(() => {
    if (!me) return;
    let s: RealtimeSocket | null = null;
    let cancelled = false;

    const onMessage = (msg: ChatMessage) => {
      queryClient.setQueryData<InfiniteData<ThreadResponse>>(keys.thread(msg.matchId), (d) => mergeMessage(d, msg));
      queryClient.setQueryData<InfiniteData<MatchesResponse>>(keys.matches, (d) => bumpMatch(d, msg));
      if (!queryClient.getQueryData(keys.matches)) void queryClient.invalidateQueries({ queryKey: keys.matches });
    };
    const onMatchRemoved = ({ matchId }: { matchId: number }) => {
      queryClient.setQueryData<InfiniteData<MatchesResponse>>(keys.matches, (d) => removeMatch(d, matchId));
      queryClient.removeQueries({ queryKey: keys.thread(matchId) });
    };
    const onMatch = (match: MatchSummary) => {
      void queryClient.invalidateQueries({ queryKey: keys.matches });
      toast(`New match: ${match.dog.name} liked you back! 🐾`, `/matches/${match.id}`);
    };

    void connectRealtime().then((sock) => {
      if (cancelled) return;
      s = sock;
      sock.on("message:new", onMessage);
      sock.on("match:new", onMatch);
      sock.on("match:removed", onMatchRemoved);
      setSocket(sock);
    });
    return () => {
      cancelled = true;
      s?.off("message:new", onMessage);
      s?.off("match:new", onMatch);
      s?.off("match:removed", onMatchRemoved);
    };
  }, [me]);

  return me ? socket : null;
}
