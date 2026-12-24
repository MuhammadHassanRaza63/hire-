const STYLES = {
  pending: "bg-fog text-slate2 ring-mist",
  live: "bg-[#fdf3e1] text-[#8a5a00] ring-signal/30",
  completed: "bg-[#e9f4ed] text-pine ring-pine/20",
  expired: "bg-[#fbecea] text-brick ring-brick/20",
};
const DOTS = { pending: "bg-slate2/50", live: "bg-signal animate-pulse", completed: "bg-pine", expired: "bg-brick" };
const LABELS = { pending: "Not started", live: "In progress", completed: "Completed", expired: "Link expired" };

export function statusKey(interview) {
  return interview.is_expired ? "expired" : interview.status;
}

export default function StatusBadge({ interview }) {
  const key = statusKey(interview);
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${STYLES[key]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${DOTS[key]}`} />
      {LABELS[key]}
    </span>
  );
}
