import { Router } from "express";
import os from "node:os";
import config from "../config.js";
import { getStatus } from "../services/modelAdapter.js";
import { isAuthorized } from "../middleware/auth.js";

const router = Router();
const startedAt = Date.now();

router.get("/health", async (req, res) => {
  const refresh = req.query.refresh === "1";
  const model = await getStatus({ refresh });
  const authorized = isAuthorized(req);

  const payload = {
    status: "ok",
    service: "revanth-one-server",
    version: config.version,
    phase: config.phase,
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    timestamp: new Date().toISOString(),
    model: {
      mode: model.mode,
      adapter: model.adapter,
      model: model.model,
      note: model.note,
    },
  };

  // Machine details stay private once the API is protected: an uptime monitor
  // only needs status, and a stranger should not read your memory figures.
  if (authorized) {
    payload.model.ollama = model.ollama;
    payload.system = {
      platform: os.platform(),
      nodeVersion: process.version,
      memoryUsedMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      totalMemoryMb: Math.round(os.totalmem() / 1024 / 1024),
      freeMemoryMb: Math.round(os.freemem() / 1024 / 1024),
    };
  }

  res.json(payload);
});

// Model-only status: cheaper call for the chat header.
router.get("/models", async (req, res) => {
  const refresh = req.query.refresh === "1";
  const status = await getStatus({ refresh });

  if (!isAuthorized(req)) {
    res.json({ mode: status.mode, adapter: status.adapter, model: status.model, note: status.note });
    return;
  }

  res.json(status);
});

export default router;
