import { Router } from "express";
import config from "../config.js";
import { requireAuth } from "../middleware/auth.js";
import { rateLimit } from "../middleware/security.js";
import {
  isEnabled,
  listEntries,
  searchEntries,
  createEntry,
  updateEntry,
  deleteEntry,
  clearEntries,
  stats,
  validateEntry,
} from "../services/memoryStore.js";

const router = Router();

// Same auth and a tighter rate limit than chat: memory writes are rare.
router.use("/memory", requireAuth);
router.use(
  "/memory",
  rateLimit({ windowMs: 60 * 1000, max: 60, key: "memory" })
);

router.get("/memory", (req, res) => {
  if (!isEnabled()) {
    res.json({ enabled: false, entries: [], stats: stats() });
    return;
  }

  const q = typeof req.query.q === "string" ? req.query.q.slice(0, 120) : "";
  const entries = q ? searchEntries(q) : listEntries();

  res.json({ enabled: true, count: entries.length, entries, stats: stats() });
});

router.post("/memory", (req, res) => {
  const body = req.body && typeof req.body === "object" ? req.body : {};

  // Consent is enforced here, not only in the UI: nothing is stored unless the
  // caller explicitly says the user approved it.
  if (body.approved !== true) {
    res.status(400).json({
      error: {
        code: "CONSENT_REQUIRED",
        message: "Saving a memory needs explicit approval: send approved: true.",
      },
    });
    return;
  }

  const { errors, entry } = validateEntry(body);
  if (errors.length) {
    res.status(400).json({ error: { code: "INVALID_REQUEST", message: errors.join(" "), details: errors } });
    return;
  }

  try {
    const created = createEntry(entry);
    res.status(201).json({ entry: created, stats: stats() });
  } catch (err) {
    res.status(err.status || 500).json({
      error: { code: err.code || "MEMORY_ERROR", message: err.message },
    });
  }
});

router.patch("/memory/:id", (req, res) => {
  const id = String(req.params.id || "");
  if (!/^[0-9a-fA-F-]{36}$/.test(id)) {
    res.status(400).json({ error: { code: "INVALID_ID", message: "That is not a valid memory id." } });
    return;
  }

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const { errors, entry } = validateEntry({ text: body.text, tags: body.tags });

  // A partial update may legitimately omit text, so only apply what was sent.
  const hasText = typeof body.text === "string";
  const hasTags = Array.isArray(body.tags);

  if (!hasText && !hasTags) {
    res.status(400).json({
      error: { code: "NOTHING_TO_UPDATE", message: "Send text, tags, or both." },
    });
    return;
  }
  if (hasText && errors.length) {
    res.status(400).json({ error: { code: "INVALID_REQUEST", message: errors.join(" "), details: errors } });
    return;
  }

  const updated = updateEntry(id, {
    text: hasText ? entry.text : undefined,
    tags: hasTags ? entry.tags : undefined,
  });

  if (!updated) {
    res.status(404).json({ error: { code: "NOT_FOUND", message: "No memory with that id." } });
    return;
  }

  res.json({ entry: updated, stats: stats() });
});

router.delete("/memory/:id", (req, res) => {
  const id = String(req.params.id || "");
  if (!/^[0-9a-fA-F-]{36}$/.test(id)) {
    res.status(400).json({ error: { code: "INVALID_ID", message: "That is not a valid memory id." } });
    return;
  }

  if (!deleteEntry(id)) {
    res.status(404).json({ error: { code: "NOT_FOUND", message: "No memory with that id." } });
    return;
  }

  res.json({ deleted: id, stats: stats() });
});

router.delete("/memory", (req, res) => {
  if (req.query.confirm !== "all") {
    res.status(400).json({
      error: { code: "CONFIRM_REQUIRED", message: "Send ?confirm=all to delete every memory." },
    });
    return;
  }

  const removed = clearEntries();
  res.json({ removed, stats: stats() });
});

export default router;
