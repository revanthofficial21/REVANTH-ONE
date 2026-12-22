import { useEffect, useMemo, useState } from "react";
import { addMemory, deleteAllMemory, deleteMemory, getMemory, updateMemory } from "../services/api.js";

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

// Memory is opt-in twice over: nothing is saved until you tick the box, and the
// server rejects a write that does not carry approved: true.
export default function Memory() {
  const [entries, setEntries] = useState([]);
  const [stats, setStats] = useState(null);
  const [enabled, setEnabled] = useState(true);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [tagText, setTagText] = useState("");
  const [approved, setApproved] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const tags = useMemo(
    () =>
      tagText
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 6),
    [tagText]
  );

  async function load(q = query) {
    setLoading(true);
    try {
      const data = await getMemory(q);
      setEntries(data.entries || []);
      setStats(data.stats || null);
      setEnabled(data.enabled !== false);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function resetDraft() {
    setDraft("");
    setTagText("");
    setApproved(false);
    setEditingId(null);
  }

  async function save(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;

    if (!editingId && !approved) {
      setError("Tick the confirmation box: nothing is saved without your approval.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (editingId) {
        await updateMemory(editingId, { text, tags });
        setNotice("Memory updated.");
      } else {
        await addMemory({ text, tags });
        setNotice("Memory saved.");
      }
      resetDraft();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function startEdit(entry) {
    setEditingId(entry.id);
    setDraft(entry.text);
    setTagText((entry.tags || []).join(", "));
    setApproved(true);
    setNotice("");
    setError("");
  }

  async function remove(entry) {
    if (!window.confirm("Delete this memory permanently?")) return;
    setBusy(true);
    try {
      await deleteMemory(entry.id);
      if (editingId === entry.id) resetDraft();
      setNotice("Memory deleted.");
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeAll() {
    if (!window.confirm("Delete every saved memory? This cannot be undone.")) return;
    setBusy(true);
    try {
      await deleteAllMemory();
      resetDraft();
      setNotice("All memories deleted.");
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page memory-page">
      <section className="card">
        <h3 className="card-title">Local memory</h3>
        <p className="hint">
          Notes you approve are stored in a file on this computer and used to give answers some
          context. Nothing is saved automatically, and nothing is sent anywhere. Delete any entry at
          any time.
        </p>

        {stats && (
          <dl className="kv tight">
            <div>
              <dt>Status</dt>
              <dd>{enabled ? "enabled" : "disabled on the server (MEMORY_ENABLED=0)"}</dd>
            </div>
            <div>
              <dt>Entries</dt>
              <dd>
                {stats.count} of {stats.maxEntries}
              </dd>
            </div>
            <div>
              <dt>File</dt>
              <dd className="mono">{stats.file}</dd>
            </div>
          </dl>
        )}
      </section>

      <section className="card">
        <h3 className="card-title">{editingId ? "Edit memory" : "Add a memory"}</h3>

        <form onSubmit={save} className="memory-form">
          <label className="field">
            <span className="field-label">What should REVANTH ONE remember?</span>
            <textarea
              className="field-input memory-text"
              rows={3}
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, 500))}
              placeholder="Example: I write backend code in Node and prefer short answers with code samples."
              disabled={busy || !enabled}
            />
            <span className="field-hint">{500 - draft.length} characters left · keep it short and factual</span>
          </label>

          <label className="field">
            <span className="field-label">Tags (optional, comma separated)</span>
            <input
              className="field-input"
              value={tagText}
              onChange={(e) => setTagText(e.target.value.slice(0, 120))}
              placeholder="work, node, style"
              disabled={busy || !enabled}
            />
          </label>

          {!editingId && (
            <label className="switch">
              <input
                type="checkbox"
                checked={approved}
                onChange={(e) => setApproved(e.target.checked)}
                disabled={busy || !enabled}
              />
              <span>I approve saving this on my computer</span>
            </label>
          )}

          <div className="row wrap">
            <button type="submit" className="send-btn" disabled={busy || !draft.trim() || !enabled}>
              {editingId ? "Save changes" : "Save memory"}
            </button>
            {(editingId || draft) && (
              <button type="button" className="ghost-btn" onClick={resetDraft} disabled={busy}>
                Cancel
              </button>
            )}
          </div>
        </form>

        <p className="hint">
          Never store passwords, keys or tokens. Obvious credential patterns are rejected on the
          server.
        </p>
      </section>

      <section className="card">
        <div className="memory-list-head">
          <h3 className="card-title">Saved memories</h3>
          <div className="memory-search">
            <input
              className="field-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  load(query);
                }
              }}
              placeholder="Search…"
              aria-label="Search memories"
            />
            <button type="button" className="ghost-btn" onClick={() => load(query)} disabled={loading}>
              Search
            </button>
            {query && (
              <button
                type="button"
                className="text-btn"
                onClick={() => {
                  setQuery("");
                  load("");
                }}
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {loading && <p className="hint">Loading…</p>}

        {!loading && entries.length === 0 && (
          <p className="hint">
            {query ? "No memory matches that search." : "Nothing saved yet. Add one above."}
          </p>
        )}

        <ul className="memory-list">
          {entries.map((entry) => (
            <li key={entry.id} className="memory-item">
              <div className="memory-item-body">
                <p className="memory-text-value">{entry.text}</p>
                <div className="memory-meta">
                  <span>{formatDate(entry.createdAt)}</span>
                  {(entry.tags || []).map((tag) => (
                    <span className="memory-tag" key={tag}>
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
              <div className="memory-item-actions">
                <button type="button" className="text-btn" onClick={() => startEdit(entry)} disabled={busy}>
                  Edit
                </button>
                <button type="button" className="text-btn danger" onClick={() => remove(entry)} disabled={busy}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>

        {entries.length > 0 && (
          <div className="row wrap">
            <button type="button" className="danger-btn" onClick={removeAll} disabled={busy}>
              Delete all memories
            </button>
          </div>
        )}
      </section>

      {error && (
        <div className="alert alert-error">
          <strong>Something went wrong</strong>
          <p>{error}</p>
          <button type="button" className="text-btn" onClick={() => setError("")}>
            Dismiss
          </button>
        </div>
      )}

      {notice && !error && (
        <div className="alert alert-notice">
          <p>{notice}</p>
          <button type="button" className="text-btn" onClick={() => setNotice("")}>
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
