import config from "../config.js";

// CORS for the API only, restricted to known origins plus the origin this
// server is itself served from (a single-process deploy is same-origin).
// Written by hand so it can see the request host: the `cors` package cannot,
// and that is exactly what broke the production build's own stylesheet.
export function corsMiddleware(req, res, next) {
  const origin = req.get("origin");

  // No Origin header: curl, a server-side call, or a same-origin GET.
  if (!origin) return next();

  const selfOrigin = req.protocol + "://" + req.get("host");
  const allowed = origin === selfOrigin || config.allowedOrigins.includes(origin);

  if (!allowed) {
    res.status(403).json({
      error: {
        code: "ORIGIN_NOT_ALLOWED",
        message: "Origin not allowed: " + origin + ". Add it to ALLOWED_ORIGINS to permit it.",
      },
    });
    return;
  }

  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Max-Age", "600");

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  next();
}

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
