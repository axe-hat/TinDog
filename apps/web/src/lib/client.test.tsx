import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { InfiniteData } from "@tanstack/react-query";
import type { ChatMessage, MatchSummary, MatchesResponse, ThreadResponse } from "@tindog/shared";
import { mergeMessage, removeMatch } from "../hooks/useRealtime";
import { PricingCards } from "../components/PricingCards";
import { timeAgo } from "./time";
import { uuid } from "./uuid";

const msg = (id: number, clientId: string | null = null, body = `m${id}`): ChatMessage => ({
  id, matchId: 1, senderId: 1, body, clientId, createdAt: new Date().toISOString(),
});

const thread = (messages: ChatMessage[]): InfiniteData<ThreadResponse> => ({
  pageParams: [undefined],
  pages: [{
    match: { id: 1, dog: { id: 2, name: "Rex", breed: "Shepherd", city: "", photoUrl: "" }, lastMessage: null, lastMessageAt: "", createdAt: "" },
    myDogId: 1, hasMore: false, messages,
  }],
});

describe("mergeMessage", () => {
  it("appends new messages", () => {
    const out = mergeMessage(thread([msg(1)]), msg(2));
    expect(out!.pages[0]!.messages.map((m) => m.id)).toEqual([1, 2]);
  });

  it("ignores a socket echo of a message already in the cache", () => {
    const out = mergeMessage(thread([msg(1), msg(2)]), msg(2));
    expect(out!.pages[0]!.messages).toHaveLength(2);
  });

  it("replaces the optimistic bubble in place when the server confirms it", () => {
    const optimistic = msg(-123, "abc", "hello");
    const out = mergeMessage(thread([msg(1), optimistic]), msg(7, "abc", "hello"));
    expect(out!.pages[0]!.messages.map((m) => m.id)).toEqual([1, 7]);
  });
});

describe("utilities", () => {
  it("formats relative times", () => {
    const now = Date.parse("2026-01-01T12:00:00Z");
    expect(timeAgo("2026-01-01T11:59:50Z", now)).toBe("just now");
    expect(timeAgo("2026-01-01T09:00:00Z", now)).toMatch(/3 hours ago/);
  });

  it("generates v4 uuids", () => {
    expect(uuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe("PricingCards", () => {
  it("renders the shared plan catalogue and marks the current plan", () => {
    render(<MemoryRouter><PricingCards current="labrador" onChoose={() => undefined} /></MemoryRouter>);
    expect(screen.getByText("Current plan")).toBeTruthy();
    expect(screen.getByText("Switch to Mastiff")).toBeTruthy();
    expect(screen.getByText(/5 Matches Per Day/)).toBeTruthy();
  });
});

describe("removeMatch", () => {
  const summary = (id: number): MatchSummary => ({
    id, dog: { id: id + 100, name: `Dog${id}`, breed: "Pug", city: "", photoUrl: "" }, lastMessage: null, lastMessageAt: "", createdAt: "",
  });
  const list = (...pages: number[][]): InfiniteData<MatchesResponse> => ({
    pageParams: pages.map(() => undefined),
    pages: pages.map((ids) => ({ matches: ids.map(summary), nextCursor: null })),
  });

  it("drops the unmatched conversation from whichever page holds it", () => {
    const out = removeMatch(list([1, 2], [3, 4]), 3);
    expect(out!.pages.map((p) => p.matches.map((m) => m.id))).toEqual([[1, 2], [4]]);
  });

  it("leaves an empty cache alone", () => {
    expect(removeMatch(undefined, 1)).toBeUndefined();
  });
});
