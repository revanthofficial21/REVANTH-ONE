import { Router } from "express";
import os from "node:os";
import config from "../config.js";
import { getStatus } from "../services/modelAdapter.js";

const router = Router();
const startedAt = Date.now();

router.get("/health", async (req, res) => {
  const refresh = req.query.refresh === "1";
  const model = await getStatus({ refresh });

  res.json({
    status: "ok",
    service: "revanth-one-server",
    version: config.version,
    phase: config.phase,
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    timestamp: new Date().toISOString(),
    model,
    system: {
      platform: os.platform(),
      nodeVersion: process.version,
      memoryUsedMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      totalMemoryMb: Math.round(os.totalmem() / 1024 / 1024),
      freeMemoryMb: Math.round(os.freemem() / 1024 / 1024),
    },
  });
});

// Model-only status: cheaper call for the chat header.
router.get("/models", async (req, res) => {
  const refresh = req.query.refresh === "1";
  res.json(await getStatus({ refresh }));
});

export default router;
