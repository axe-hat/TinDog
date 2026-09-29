import { Link } from "react-router";
import { ApiError } from "../lib/api";

/** Friendly upsell when the API answers 429 quota_exceeded. */
export function QuotaNotice({ error }: { error: unknown }) {
  if (!(error instanceof ApiError) || error.code !== "quota_exceeded") return null;
  const resetsAt = (error.details as { resetsAt?: string } | undefined)?.resetsAt;
  return (
    <div className="alert alert-warning d-flex flex-wrap align-items-center gap-2 justify-content-between" role="alert">
      <span>
        {error.message}
        {resetsAt && <> Resets at {new Date(resetsAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.</>}
      </span>
      <Link to="/plans" className="btn btn-sm btn-tindog">See plans</Link>
    </div>
  );
}
