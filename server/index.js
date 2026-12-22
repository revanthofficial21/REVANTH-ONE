import config, { envFile } from "./config.js";
import app, { clientDist, hasClientBuild } from "./app.js";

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

if (!config.ollama.urlValid) {
  console.error("[fatal] OLLAMA_URL must be an http(s) URL. Got: " + config.ollama.url);
  process.exit(1);
}

const server = app.listen(config.port, config.host, () => {
  console.log("");
  console.log("  REVANTH ONE backend  v" + config.version + "  (phase " + config.phase + ")");
  console.log("  http://" + config.host + ":" + config.port + "/api/health");
  console.log("  model adapter: ollama at " + config.ollama.url + " (" + config.ollama.model + ")");
  console.log("  client build: " + (hasClientBuild ? clientDist : "not found (dev mode)"));
  console.log("  access token: " + (config.authToken ? "required" : "not set (local mode)"));
  console.log("  trust proxy: " + (config.trustProxy ? "on" : "off"));
  console.log("  env file: " + (envFile || "none (using the process environment)"));
  console.log("  memory: " + (config.memory.enabled ? config.dataDir : "disabled"));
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
