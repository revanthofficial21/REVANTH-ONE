import http from "node:http";
import { once } from "node:events";

// A deterministic stand-in for Ollama. No model, no GPU, no download: it speaks
// the two endpoints the adapter uses, so streaming can be tested in CI.

export async function startFakeOllama(options = {}) {
  const {
    reply = "Hello from the fake model.",
    chunkSize = 7,
    failChat = false,
    failStatus = 500,
    malformedLine = false,
    splitLine = false,
    closeEarly = false,
    hang = false,
    chunkDelay = 2,
  } = options;

  // Counters so a test can tell a finished stream from an aborted one.
  let closedConnections = 0;
  let completedStreams = 0;

  const server = http.createServer(async (req, res) => {
    if (req.method === "GET" && req.url === "/api/tags") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ models: [{ name: "qwen2.5:0.5b" }] }));
      return;
    }

    if (req.method === "POST" && req.url === "/api/chat") {
      let body = "";
      for await (const chunk of req) body += chunk;

      let parsed = {};
      try {
        parsed = JSON.parse(body);
      } catch {
        parsed = {};
      }

      if (failChat) {
        res.writeHead(failStatus, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "model exploded" }));
        return;
      }

      if (hang) {
        // Never answer: the adapter's timeout must handle this.
        return;
      }

      if (!parsed.stream) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ message: { role: "assistant", content: reply }, done: true }));
        return;
      }

      res.writeHead(200, { "Content-Type": "application/x-ndjson" });

      let aborted = false;
      res.on("close", () => {
        if (res.writableEnded) return;
        aborted = true;
        closedConnections += 1;
      });

      const pieces = [];
      for (let i = 0; i < reply.length; i += chunkSize) pieces.push(reply.slice(i, i + chunkSize));

      let index = 0;
      for (const piece of pieces) {
        // A real server stops generating when the client disconnects; so does
        // this one, which is what makes the abort assertion meaningful.
        if (aborted || res.writableEnded || res.destroyed) return;
        const line = JSON.stringify({ message: { role: "assistant", content: piece }, done: false }) + "\n";

        if (splitLine && index === 1) {
          // Split a line across two writes to prove the adapter buffers.
          const half = Math.floor(line.length / 2);
          res.write(line.slice(0, half));
          await new Promise((r) => setTimeout(r, 5));
          res.write(line.slice(half));
        } else {
          res.write(line);
        }

        if (malformedLine && index === 1) res.write("{ this is not json }\n");

        index += 1;
        await new Promise((r) => setTimeout(r, chunkDelay));
      }

      if (closeEarly) {
        res.destroy();
        return;
      }

      res.write(JSON.stringify({ done: true }) + "\n");
      completedStreams += 1;
      res.end();
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "not found" }));
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  return {
    url: "http://127.0.0.1:" + server.address().port,
    close: () => new Promise((resolve) => server.close(resolve)),
    closedConnections: () => closedConnections,
    completedStreams: () => completedStreams,
    server,
  };
}

// Collects an SSE response into ordered events.
export function parseSSE(text) {
  return text
    .split("\n\n")
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      let event = "message";
      let data = "";
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) data += line.slice(5).trim();
      }
      let parsed = data;
      try {
        parsed = JSON.parse(data);
      } catch {
        /* keep the string */
      }
      return { event, data: parsed };
    });
}
