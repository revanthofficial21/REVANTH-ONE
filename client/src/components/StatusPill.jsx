const MODE_TEXT = {
  ollama: "OLLAMA",
  mock: "MOCK",
  offline: "OFFLINE",
  unknown: "CHECKING",
  checking: "CHECKING",
};

export default function StatusPill({ health, onClick, compact = false }) {
  let mode = "checking";

  if (health.state === "down") mode = "offline";
  else if (health.state === "ok") mode = (health.data.model && health.data.model.mode) || "unknown";

  const label = MODE_TEXT[mode] || "CHECKING";

  return (
    <button
      type="button"
      className={"status-pill status-" + mode + (compact ? " compact" : "")}
      onClick={onClick}
      title={
        health.state === "down"
          ? health.error || "Backend unreachable"
          : "Click to recheck the backend and the local model"
      }
    >
      <span className="status-dot" aria-hidden="true" />
      <span className="status-label">{label}</span>
    </button>
  );
}
