import crypto from "node:crypto";
import config from "../config.js";

// Optional shared-secret gate. Off for local use (no AUTH_TOKEN), required as
// soon as the backend is reachable by anyone but you.

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function readToken(req) {
  const header = req.get("authorization") || "";
  if (header.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
  return "";
}

export function isAuthorized(req) {
  if (!config.authToken) return true;
  const token = readToken(req);
  return Boolean(token) && safeEqual(token, config.authToken);
}

export function requireAuth(req, res, next) {
  if (isAuthorized(req)) return next();

  res.status(401).json({
    error: {
      code: "UNAUTHORIZED",
      message:
        "This deployment requires an access token. Add it in Settings, under Access token.",
    },
  });
}
