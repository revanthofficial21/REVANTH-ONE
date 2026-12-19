import express from "express";
import config from "./config.js";
import healthRoutes from "./routes/health.js";
import chatRoutes from "./routes/chat.js";
import { corsMiddleware, securityHeaders, rateLimit } from "./middleware/security.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";

const app = express();

app.disable("x-powered-by");
app.set("trust proxy", false);

app.use(securityHeaders);
app.use(corsMiddleware);
app.use(express.json({ limit: config.limits.jsonBodyLimit }));

// Global ceiling on all API traffic.
app.use("/api", rateLimit({ windowMs: 60000, max: 120, key: "global" }));

app.use("/api", healthRoutes);
app.use("/api", chatRoutes);

app.use(notFound);
app.use(errorHandler);

const server = app.listen(config.port, config.host, () => {
  console.log("");
  console.log("  REVANTH ONE backend  v" + config.version + "  (phase " + config.phase + ")");
  console.log("  http://" + config.host + ":" + config.port + "/api/health");
  console.log("  model adapter: ollama at " + config.ollama.url + " (" + config.ollama.model + ")");
  console.log("  allowed origins: " + config.allowedOrigins.join(", "));
  console.log("");
});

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
