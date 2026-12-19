import cors from "cors";
import config from "../config.js";

// CORS restricted to the known frontend origins.
export const corsMiddleware = cors({
  origin(origin, callback) {
    // No Origin header: same-origin request, curl, or a server-side call.
    if (!origin) return callback(null, true);
    if (config.allowedOrigins.includes(origin)) return callback(null, true);
    const err = new Error("Origin not allowed: " + origin + ". Add it to ALLOWED_ORIGINS to permit it.");
    err.status = 403;
    err.code = "ORIGIN_NOT_ALLOWED";
    return callback(err);
  },
  methods: ["GET", "POST"],
  allowedHeaders: ["Content-Type"],
  maxAge: 600,
});

// Conservative security headers. No extra dependency needed.
export function securityHeaders(req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  res.setHeader("Permissions-Policy", "geolocation=(), camera=(), microphone=(self)");
  res.setHeader("Cache-Control", "no-store");
  next();
}

// Simple in-memory rate limiter. Enough for one local user; replaced by a
// shared store only when REVANTH ONE is deployed for several devices.
export function rateLimit({ windowMs, max, key = "global" }) {
  const hits = new Map();

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    const id = key + ":" + (req.ip || "unknown");
    const entry = hits.get(id) || { count: 0, resetAt: now + windowMs };

    if (now > entry.resetAt) {
      entry.count = 0;
      entry.resetAt = now + windowMs;
    }

    entry.count += 1;
    hits.set(id, entry);

    res.setHeader("X-RateLimit-Limit", String(max));
    res.setHeader("X-RateLimit-Remaining", String(Math.max(0, max - entry.count)));

    if (entry.count > max) {
      res.status(429).json({
        error: {
          code: "RATE_LIMITED",
          message: "Too many requests. Wait a minute and try again.",
        },
      });
      return;
    }

    // Keep the map from growing without bound.
    if (hits.size > 500) {
      for (const [k, v] of hits) if (now > v.resetAt) hits.delete(k);
    }

    next();
  };
}
