import { Router } from "express";
import config from "../config.js";
import { chat, streamChat, invalidateStatus } from "../services/modelAdapter.js";
import { rateLimit } from "../middleware/security.js";
import { requireAuth } from "../middleware/auth.js";
import { withMemory } from "../services/prompt.js";

const router = Router();

const ROLES = ["user", "assistant", "system"];

// Strict validation: anything unexpected is rejected with a readable message.
export function validateBody(body) {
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
    errors.push("messages may contain at most " + config.limits.maxMessages + " items.");
  }

  const clean = [];

  messages.forEach((message, index) => {
    if (!message || typeof message !== "object" || Array.isArray(message)) {
      errors.push("messages[" + index + "] must be an object.");
      return;
    }

    if (!ROLES.includes(message.role)) {
      errors.push("messages[" + index + "].role must be one of: " + ROLES.join(", ") + ".");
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
        "messages[" + index + "].content exceeds " + config.limits.maxContentChars + " characters."
      );
      return;
    }

    clean.push({ role: message.role, content });
  });

  if (clean.length && clean[clean.length - 1].role !== "user") {
    errors.push('The last message must have role "user".');
  }

  return { errors, messages: clean };
}

const chatLimit = rateLimit({
  windowMs: config.limits.rateLimitWindowMs,
  max: config.limits.rateLimitMax,
  key: "chat",
});

function sendValidationError(res, errors) {
  res.status(400).json({
    error: { code: "INVALID_REQUEST", message: errors.join(" "), details: errors },
  });
}

// Never forward a raw internal error to the browser. Status codes from the
// model endpoint are safe to keep; everything else becomes one clear sentence.
export function publicError(err) {
  const message = String((err && err.message) || "");
  if (/^HTTP \d{3}/.test(message)) return message.slice(0, 120);
  if (err && err.name === "AbortError") return "The request was cancelled.";
  if (/timeout|timed out/i.test(message)) return "The model did not answer in time.";
  return "The model did not answer. Check the server terminal for details.";
}

// ---------------------------------------------------------------- non-streaming

router.post("/chat", chatLimit, requireAuth, async (req, res, next) => {
  try {
    const { errors, messages } = validateBody(req.body);
    if (errors.length) return sendValidationError(res, errors);

    const trimmed = messages.slice(-config.limits.maxMessages);
    const { messages: withMemoryMessages, memoryUsed } = withMemory(trimmed);
    const result = await chat(withMemoryMessages);

    res.json({ ...result, memoryUsed, timestamp: new Date().toISOString() });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------- streaming

// Server-Sent Events. The shape mirrors the non-streaming reply so the client
// can treat both the same way: meta -> delta* -> done | error.
router.post("/chat/stream", chatLimit, requireAuth, async (req, res) => {
  const { errors, messages } = validateBody(req.body);
  if (errors.length) return sendValidationError(res, errors);

  const trimmed = messages.slice(-config.limits.maxMessages);
  const { messages: modelMessages, memoryUsed } = withMemory(trimmed);

  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-store",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  if (typeof res.flushHeaders === "function") res.flushHeaders();

  let closed = false;
  const controller = new AbortController();

  // The user closing the tab or pressing Stop aborts the upstream model call,
  // so a slow model does not keep generating for nobody.
  //
  // This listens on the *response*: `req.on("close")` fires as soon as the
  // request body has been read, which marked every stream as abandoned and left
  // the browser waiting for a response that never ended.
  res.on("close", () => {
    if (res.writableEnded) return;
    closed = true;
    controller.abort();
  });

  const send = (event, data) => {
    if (closed || res.writableEnded) return;
    res.write("event: " + event + "\ndata: " + JSON.stringify(data) + "\n\n");
  };

  const started = Date.now();
  let chars = 0;

  try {
    const result = await streamChat(modelMessages, {
      signal: controller.signal,
      onMeta: (meta) => send("meta", { mode: meta.mode, model: meta.model, memoryUsed }),
      onDelta: (text) => {
        chars += text.length;
        send("delta", { text });
      },
    });

    send("done", {
      mode: result.mode,
      model: result.model,
      latencyMs: Date.now() - started,
      chars,
      memoryUsed,
      warning: result.warning || null,
    });
  } catch (err) {
    if (!closed) {
      console.error("[chat/stream] " + ((err && err.message) || "unknown error"));
      send("error", { message: publicError(err), code: "STREAM_FAILED" });
    }
  } finally {
    if (!closed && !res.writableEnded) res.end();
  }
});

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
