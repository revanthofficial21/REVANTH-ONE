import express from "express";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import config from "./config.js";
import healthRoutes from "./routes/health.js";
import chatRoutes from "./routes/chat.js";
import memoryRoutes from "./routes/memory.js";
import { corsMiddleware, securityHeaders, rateLimit, hostGuard } from "./middleware/security.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";

// The Express app, with no listen() call: index.js starts it, and the tests
// import this file directly so they can bind an ephemeral port.

const here = path.dirname(fileURLToPath(import.meta.url));
export const clientDist = path.resolve(here, "..", "client", "dist");
const indexHtml = path.join(clientDist, "index.html");
export const hasClientBuild = fs.existsSync(indexHtml);

const app = express();

app.disable("x-powered-by");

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
app.use("/api", memoryRoutes);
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

export default app;
