export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div className="text-center py-5">
      <div className="spinner-border text-danger" role="status" aria-label={label} />
    </div>
  );
}
