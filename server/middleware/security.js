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
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Max-Age", "600");

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  next();
}

// A loopback-bound server should only answer to loopback names. Without this,
// a page on any domain can point its DNS at 127.0.0.1 (DNS rebinding) and talk
// to the local API as if it were same-origin.
const LOOPBACK_NAMES = ["127.0.0.1", "localhost", "::1", "0:0:0:0:0:0:0:1"];

export function hostGuard(req, res, next) {
  // Only enforced for loopback-bound servers, or when ALLOWED_HOSTS is set.
  if (!config.bindsLoopback && config.allowedHosts.length === 0) return next();

  const hostHeader = String(req.get("host") || "").toLowerCase();
  const hostname = hostHeader.replace(/^\[/, "").split("]")[0].split(":")[0];

  const allowed = config.allowedHosts.length ? config.allowedHosts : LOOPBACK_NAMES;

  if (allowed.includes(hostname)) return next();

  res.status(421).json({
    error: {
      code: "HOST_NOT_ALLOWED",
      message:
        "This server only answers to " +
        allowed.join(", ") +
        ". Set ALLOWED_HOSTS to add a host name.",
    },
  });
}

// Conservative security headers. No extra dependency needed.
export function securityHeaders(req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Permissions-Policy", "geolocation=(), camera=(), microphone=(self)");

  // Defence in depth: the client builds every reply as React elements, and this
  // makes a mistake there much less dangerous. 'unsafe-inline' is limited to
  // styles; scripts must be same-origin files.
  res.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "font-src 'self'",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join("; ")
  );

  if (req.secure) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }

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
