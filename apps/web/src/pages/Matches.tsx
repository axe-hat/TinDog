import { Link } from "react-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { keys } from "../lib/queryClient";
import { timeAgo } from "../lib/time";
import { Spinner } from "../components/Spinner";

export default function Matches() {
  const query = useInfiniteQuery({
    queryKey: keys.matches,
    queryFn: ({ pageParam }) => api.matches(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
  const matches = query.data?.pages.flatMap((p) => p.matches) ?? [];

  return (
    <main className="app-shell py-4">
      <div className="container" style={{ maxWidth: 640 }}>
        <h1 className="h4 fw-bold mb-4">Your matches</h1>

        {query.isPending ? (
          <Spinner />
        ) : matches.length === 0 ? (
          <div className="empty-state">
            <div className="fs-1 mb-2">💔</div>
            <h2 className="h5">No matches yet</h2>
            <p>Head to Discover and start swiping to meet some good boys and girls.</p>
            <Link to="/discover" className="btn btn-tindog">Start swiping</Link>
          </div>
        ) : (
          <div className="d-flex flex-column gap-3">
            {matches.map((m) => (
              <Link to={`/matches/${m.id}`} className="match-row" key={m.id}>
                <img src={m.dog.photoUrl} alt="" loading="lazy" />
                <div className="flex-grow-1 min-w-0">
                  <div className="d-flex justify-content-between gap-2">
                    <span className="fw-bold">{m.dog.name} <span className="text-muted-2 fw-normal small">· {m.dog.breed}</span></span>
                    <span className="text-muted-2 small text-nowrap">{timeAgo(m.lastMessageAt)}</span>
                  </div>
                  <div className="text-muted-2 small text-truncate">{m.lastMessage ?? "Say hello 👋"}</div>
                </div>
              </Link>
            ))}
            {query.hasNextPage && (
              <button className="btn btn-outline-secondary rounded-pill" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
                {query.isFetchingNextPage ? "Loading…" : "Load more"}
              </button>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
