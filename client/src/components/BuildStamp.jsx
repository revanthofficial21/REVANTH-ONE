/* global __REVANTH_VERSION__, __REVANTH_BUILD__ */
// Small readable stamp so a stale copy in the browser is obvious at a glance.
export default function BuildStamp({ health }) {
  const apiVersion = health && health.data ? health.data.version : "unknown";

  return (
    <footer className="build-stamp">
      <span>REVANTH ONE v{__REVANTH_VERSION__}</span>
      <span className="dot-sep">·</span>
      <span>build {__REVANTH_BUILD__}</span>
      <span className="dot-sep">·</span>
      <span>api {apiVersion}</span>
    </footer>
  );
}
