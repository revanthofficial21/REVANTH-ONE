import express from "express";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import config, { envFile } from "./config.js";
import healthRoutes from "./routes/health.js";
import chatRoutes from "./routes/chat.js";
import { corsMiddleware, securityHeaders, rateLimit, hostGuard } from "./middleware/security.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(here, "..", "client", "dist");
const indexHtml = path.join(clientDist, "index.html");
const hasClientBuild = fs.existsSync(indexHtml);

// ---- startup guards -------------------------------------------------------
// A production build listening on anything other than loopback is reachable by
// other people. Starting that without a token would be an open assistant, so
// refuse instead of failing open.
if (config.nodeEnv === "production" && !config.bindsLoopback && !config.authToken && !config.allowInsecure) {
  console.error("");
  console.error("  [fatal] Refusing to start.");
  console.error("  NODE_ENV=production is listening on " + config.host + ", which is not loopback,");
  console.error("  and AUTH_TOKEN is empty. Anyone who can reach this port could chat with it.");
  console.error("");
  console.error("  Fix: set AUTH_TOKEN to a long random value:");
  console.error('    node -e "console.log(require(\'crypto\').randomBytes(24).toString(\'hex\'))"');
  console.error("  Or, if you really mean it, set ALLOW_INSECURE=1.");
  console.error("");
  process.exit(1);
}

if (!config.bindsLoopback && !config.authToken) {
  console.warn("");
  console.warn("  [warn] Listening on " + config.host + " with no AUTH_TOKEN.");
  console.warn("         Anyone on this network can use the assistant. Set AUTH_TOKEN.");
  console.warn("");
}

const app = express();

app.disable("x-powered-by");

// Behind Render / Fly / nginx the real client IP arrives in a header. Only
// trust it when the operator says a proxy is in front (TRUST_PROXY=1), or a
// direct client could spoof its address and skip the rate limits.
if (config.trustProxy) app.set("trust proxy", 1);

app.use(hostGuard);
app.use(securityHeaders);
app.use(express.json({ limit: config.limits.jsonBodyLimit }));

// ---- API ----
// CORS applies to the API only. Static client files are same-origin by design.
app.use("/api", corsMiddleware);
app.use("/api", rateLimit({ windowMs: 60000, max: 120, key: "global" }));
app.use("/api", healthRoutes);
app.use("/api", chatRoutes);
app.use("/api", notFound);

// ---- Client ----
// In production one process serves the built React app, so a deploy is a
// single service on a single port.
if (hasClientBuild) {
  app.use(
    express.static(clientDist, {
      index: false,
      maxAge: "1h",
      setHeaders(res, filePath) {
        if (filePath.endsWith("index.html")) {
          res.setHeader("Cache-Control", "no-store");
          return;
        }
        // Vite fingerprints these filenames, so they can be cached for good.
        if (filePath.includes(path.sep + "assets" + path.sep)) {
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        }
      },
    })
  );

  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api/")) return next();
    res.sendFile(indexHtml, (err) => {
      if (err) next(err);
    });
  });
} else {
  app.get("/", (req, res) => {
    res.json({
      service: "revanth-one-server",
      version: config.version,
      note: "No client build found. Run npm run build, or use the Vite dev server on http://localhost:5173.",
    });
  });
}

app.use(notFound);
app.use(errorHandler);

const server = app.listen(config.port, config.host, () => {
  console.log("");
  console.log("  REVANTH ONE backend  v" + config.version + "  (phase " + config.phase + ")");
  console.log("  http://" + config.host + ":" + config.port + "/api/health");
  console.log("  model adapter: ollama at " + config.ollama.url + " (" + config.ollama.model + ")");
  console.log("  client build: " + (hasClientBuild ? clientDist : "not found (dev mode)"));
  console.log("  access token: " + (config.authToken ? "required" : "not set (local mode)"));
  console.log("  trust proxy: " + (config.trustProxy ? "on" : "off"));
  console.log("  env file: " + (envFile || "none (using the process environment)"));
  console.log("  allowed origins: " + config.allowedOrigins.join(", "));
  console.log("");
});

// Slow or stalled clients should not be able to hold a connection open for
// minutes. Node's defaults (60 s headers, 300 s request) are generous for a
// personal assistant.
server.headersTimeout = 15000;
server.requestTimeout = 30000;
server.keepAliveTimeout = 5000;

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(
      "[fatal] Port " + config.port + " is already in use. Close the other process or set PORT=5051."
    );
  } else {
    console.error("[fatal] " + err.message);
  }
  process.exit(1);
});

function shutdown(signal) {
  console.log("\n[server] " + signal + " received, shutting down.");
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

process.on("unhandledRejection", (reason) => {
  console.error("[server] unhandled rejection:", reason);
});

export default app;
