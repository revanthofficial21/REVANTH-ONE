import StatusPill from "./StatusPill.jsx";

export default function TopBar({ title, health, onRefresh, onMenu }) {
  return (
    <header className="topbar">
      <button
        type="button"
        className="icon-btn menu-btn"
        onClick={onMenu}
        aria-label="Toggle navigation"
      >
        <span className="menu-lines" aria-hidden="true" />
      </button>

      <div className="topbar-title">
        <h1>{title}</h1>
        <p className="topbar-sub">REVANTH ONE · personal intelligence system</p>
      </div>

      <div className="topbar-right">
        <StatusPill health={health} onClick={onRefresh} />
      </div>
    </header>
  );
}
