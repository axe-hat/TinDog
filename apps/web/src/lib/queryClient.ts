import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "./api";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Retry network blips, never client errors.
      retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
    },
  },
});

export const keys = {
  me: ["me"] as const,
  discover: (filters: object) => ["discover", filters] as const,
  matches: ["matches"] as const,
  thread: (matchId: number) => ["thread", matchId] as const,
};
