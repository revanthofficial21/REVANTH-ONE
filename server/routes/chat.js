import { Router } from "express";
import config from "../config.js";
import { chat, invalidateStatus } from "../services/modelAdapter.js";
import { rateLimit } from "../middleware/security.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

const ROLES = ["user", "assistant", "system"];

// Strict validation: anything unexpected is rejected with a readable message.
function validateBody(body) {
  const errors = [];

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { errors: ["Request body must be a JSON object."], messages: [] };
  }

  const { messages } = body;

  if (!Array.isArray(messages)) {
    return { errors: ["messages must be an array."], messages: [] };
  }

  if (messages.length === 0) {
    errors.push("messages must contain at least one message.");
  }

  if (messages.length > config.limits.maxMessages) {
    errors.push(
      "messages may contain at most " + config.limits.maxMessages + " items."
    );
  }

  const clean = [];

  messages.forEach((message, index) => {
    if (!message || typeof message !== "object" || Array.isArray(message)) {
      errors.push("messages[" + index + "] must be an object.");
      return;
    }

    if (!ROLES.includes(message.role)) {
      errors.push(
        "messages[" + index + "].role must be one of: " + ROLES.join(", ") + "."
      );
    }

    if (typeof message.content !== "string") {
      errors.push("messages[" + index + "].content must be a string.");
      return;
    }

    const content = message.content.trim();

    if (!content) {
      errors.push("messages[" + index + "].content must not be empty.");
      return;
    }

    if (content.length > config.limits.maxContentChars) {
      errors.push(
        "messages[" +
          index +
          "].content exceeds " +
          config.limits.maxContentChars +
          " characters."
      );
      return;
    }

    clean.push({ role: message.role, content });
  });

  if (clean.length && clean[clean.length - 1].role !== "user") {
    errors.push("The last message must have role \"user\".");
  }

  return { errors, messages: clean };
}

router.post(
  "/chat",
  rateLimit({
    windowMs: config.limits.rateLimitWindowMs,
    max: config.limits.rateLimitMax,
    key: "chat",
  }),
  requireAuth,
  async (req, res, next) => {
    try {
      const { errors, messages } = validateBody(req.body);

      if (errors.length) {
        res.status(400).json({
          error: { code: "INVALID_REQUEST", message: errors.join(" "), details: errors },
        });
        return;
      }

      // Keep the last N messages so a long conversation cannot blow up memory
      // or the model's context window on a 4 GB machine.
      const trimmed = messages.slice(-config.limits.maxMessages);
      const result = await chat(trimmed);

      res.json({
        ...result,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  }
);

// Force a fresh model probe (used by the "Recheck" button).
router.post("/chat/refresh", requireAuth, async (req, res, next) => {
  try {
    invalidateStatus();
    res.json({ status: "refreshed" });
  } catch (err) {
    next(err);
  }
});

export default router;
