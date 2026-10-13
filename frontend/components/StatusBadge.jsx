const STYLES = {
  pending: "bg-mist text-slate2",
  live: "bg-signal/20 text-[#8a5a00]",
  completed: "bg-pine/15 text-pine",
  expired: "bg-brick/15 text-brick",
};

export default function StatusBadge({ interview }) {
  const key = interview.is_expired ? "expired" : interview.status;
  const label = { pending: "Not started", live: "In progress", completed: "Completed", expired: "Link expired" }[key];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${STYLES[key]}`}>
      {key === "live" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-signal" />}
      {label}
    </span>
  );
}
