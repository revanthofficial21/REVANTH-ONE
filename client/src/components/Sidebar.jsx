import { useEffect } from "react";

const NAV = [
  { id: "dashboard", label: "Dashboard", glyph: "◈", phase: 1 },
  { id: "chat", label: "AI Chat", glyph: "◇", phase: 1 },
  { id: "voice", label: "Voice", glyph: "◎", phase: 3 },
  { id: "memory", label: "Memory", glyph: "▤", phase: 1 },
  { id: "tasks", label: "Tasks", glyph: "✓", phase: 4 },
  { id: "notes", label: "Notes", glyph: "▥", phase: 4 },
  { id: "reminders", label: "Reminders", glyph: "◷", phase: 4 },
  { id: "projects", label: "Projects", glyph: "▧", phase: 5 },
  { id: "documents", label: "Documents", glyph: "▦", phase: 5 },
  { id: "settings", label: "Settings", glyph: "⚙", phase: 1 },
];

export default function Sidebar({ route, open, onNavigate, onClose }) {
  // Escape should close the drawer, like every other panel on the web.
  useEffect(() => {
    if (!open) return undefined;
    function onKey(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <>
      {open && <div className="backdrop" onClick={onClose} aria-hidden="true" />}

      <aside className={"sidebar" + (open ? " open" : "")}>
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <span className="brand-ring" />
            <span className="brand-core" />
          </div>
          <div className="brand-text">
            <strong>REVANTH ONE</strong>
            <span>local-first assistant</span>
          </div>
        </div>

        <nav className="nav" aria-label="Main navigation">
          {NAV.map((item) => {
            const active = route === item.id;
            const locked = item.phase > 1;

            return (
              <button
                key={item.id}
                type="button"
                className={"nav-item" + (active ? " active" : "") + (locked ? " locked" : "")}
                onClick={() => {
                  if (!locked) onNavigate(item.id);
                }}
                disabled={locked}
                title={locked ? "Available in phase " + item.phase : item.label}
              >
                <span className="nav-glyph" aria-hidden="true">
                  {item.glyph}
                </span>
                <span className="nav-label">{item.label}</span>
                {locked && <span className="nav-badge">P{item.phase}</span>}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-foot">
          <p>Local-first. No account. Nothing leaves this machine.</p>
        </div>
      </aside>
    </>
  );
}
