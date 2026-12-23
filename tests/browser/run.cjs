#!/usr/bin/env node
/*
 * Browser test suite for REVANTH ONE.
 *
 * Starts the real production server on a free port, drives it with a real
 * browser, and checks the 12 behaviours the review asked for plus a few more.
 *
 * No model is needed: the server runs in mock mode (OLLAMA_URL points at a
 * closed port), so results are deterministic.
 *
 *   node tests/browser/run.cjs
 *
 * A browser is required. In CI, `npm ci` installs puppeteer with its own
 * Chromium. Locally, set PUPPETEER_EXECUTABLE_PATH to use an existing Chrome.
 */

const { spawn } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");

const REPO = path.resolve(__dirname, "..", "..");
const ARTIFACTS = path.join(__dirname, "artifacts");

function loadPuppeteer() {
  try {
    return { lib: require("puppeteer"), core: false };
  } catch {
    try {
      return { lib: require("puppeteer-core"), core: true };
    } catch {
      console.error("Neither puppeteer nor puppeteer-core is installed. Run: npm ci --prefix tests");
      process.exit(2);
    }
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function waitForHealth(base, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(base + "/api/health");
      if (res.ok) return await res.json();
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("the server did not answer /api/health within " + timeoutMs + "ms");
}

const results = [];
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log((ok ? "  PASS  " : "  FAIL  ") + name + (ok || !detail ? "" : "  -> " + detail));
}

async function check(name, fn) {
  try {
    await fn();
    record(name, true);
  } catch (err) {
    record(name, false, err.message);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

(async () => {
  fs.mkdirSync(ARTIFACTS, { recursive: true });

  const distIndex = path.join(REPO, "client", "dist", "index.html");
  if (!fs.existsSync(distIndex)) {
    console.error("client/dist is missing. Run: npm run build");
    process.exit(2);
  }

  const port = await freePort();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "revanth-browser-"));
  const base = "http://localhost:" + port;

  const server = spawn(process.execPath, ["server/index.js"], {
    cwd: REPO,
    env: {
      ...process.env,
      PORT: String(port),
      HOST: "127.0.0.1",
      NODE_ENV: "test",
      DATA_DIR: dataDir,
      // A closed port keeps the adapter in labelled mock mode.
      OLLAMA_URL: "http://127.0.0.1:9",
      AUTH_TOKEN: "",
      MEMORY_ENABLED: "1",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let serverLog = "";
  server.stdout.on("data", (d) => {
    serverLog += d.toString();
  });
  server.stderr.on("data", (d) => {
    serverLog += d.toString();
  });

  let browser;
  const consoleErrors = [];

  try {
    await waitForHealth(base);

    const { lib: puppeteer, core } = loadPuppeteer();
    const launchOptions = { headless: true, args: ["--no-sandbox", "--disable-gpu"] };
    if (core) {
      const exe = process.env.PUPPETEER_EXECUTABLE_PATH || process.env.CHROME_PATH;
      if (!exe) throw new Error("puppeteer-core needs PUPPETEER_EXECUTABLE_PATH set to a Chrome binary");
      launchOptions.executablePath = exe;
    }

    browser = await puppeteer.launch(launchOptions);
    const page = await browser.newPage();

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push("pageerror: " + err.message));
    page.on("dialog", (dialog) => dialog.accept());

    await page.setViewport({ width: 1280, height: 900 });

    // ---- 1. application starts and loads ----
    await page.goto(base + "/", { waitUntil: "networkidle2" });
    await check("1. application loads", async () => {
      const title = await page.title();
      assert(title === "REVANTH ONE", "unexpected title: " + title);
      await page.waitForSelector(".app", { timeout: 10000 });
    });

    // ---- 2. dashboard renders ----
    await check("2. dashboard renders its cards", async () => {
      const counts = await page.evaluate(() => ({
        hero: Boolean(document.querySelector(".hero")),
        quick: Boolean(document.querySelector(".quick-card")),
        stats: document.querySelectorAll(".stat").length,
        health: Boolean(document.querySelector(".kv")),
        heading: document.querySelector(".hero h2")?.textContent || "",
      }));
      assert(counts.hero, "hero missing");
      assert(counts.quick, "quick command card missing");
      assert(counts.stats >= 3, "expected 3 stat cards, saw " + counts.stats);
      assert(counts.health, "system health table missing");
      assert(/REVANTH ONE/.test(counts.heading), "hero heading missing");
    });

    // ---- 3. health status appears ----
    await check("3. health status is filled in", async () => {
      const service = await page.evaluate(() => {
        const rows = [...document.querySelectorAll(".kv dd")].map((d) => d.textContent.trim());
        return rows[0] || "";
      });
      assert(/revanth-one-server/.test(service), "service row not filled: " + service);
    });

    // ---- 4. mock mode is labelled ----
    await check("4. mock mode is labelled MOCK", async () => {
      const label = await page.$eval(".status-label", (el) => el.textContent.trim());
      assert(label === "MOCK", "expected MOCK badge, saw " + label);
    });

    // ---- 5. no clipped text in dashboard cards ----
    await check("5. dashboard cards are not clipped", async () => {
      const result = await page.evaluate(() => {
        // Cards must contain their own content.
        const clippedCards = [...document.querySelectorAll(".card")]
          .filter((el) => el.scrollHeight > el.clientHeight + 2 && getComputedStyle(el).overflow !== "auto")
          .map((el) => el.className);

        // The hero clips on purpose (its glow sits outside the box), so check
        // that its actual text is inside it instead of comparing scrollHeight.
        const hero = document.querySelector(".hero").getBoundingClientRect();
        const heroTextFits = [".hero h2", ".hero-sub", ".hero-actions"].every((selector) => {
          const el = document.querySelector(selector);
          if (!el) return false;
          const box = el.getBoundingClientRect();
          return box.top >= hero.top - 1 && box.bottom <= hero.bottom + 1;
        });

        return { clippedCards, heroTextFits };
      });

      assert(result.clippedCards.length === 0, "clipped cards: " + result.clippedCards.join(", "));
      assert(result.heroTextFits, "hero text overflows its own box");
    });

    // ---- 6. navigation ----
    await check("6. navigation moves between pages", async () => {
      await page.click('.nav-item:nth-of-type(2)');
      await page.waitForSelector(".chat-page", { timeout: 5000 });
      await page.click('.nav-item:nth-of-type(1)');
      await page.waitForSelector(".dashboard", { timeout: 5000 });
    });

    // ---- 7. chat input visible ----
    await page.goto(base + "/#/chat", { waitUntil: "networkidle2" });
    await check("7. chat composer is visible", async () => {
      await page.waitForSelector(".composer-input", { timeout: 5000 });
      const box = await page.evaluate(() => {
        const el = document.querySelector(".composer").getBoundingClientRect();
        return { bottom: Math.round(el.bottom), height: window.innerHeight };
      });
      assert(box.bottom <= box.height + 1, "composer is below the viewport: " + JSON.stringify(box));
    });

    // ---- 8. sending a message ----
    await check("8. chat submission works", async () => {
      await page.type(".composer-input", "hello there");
      await page.click(".send-btn");
      await page.waitForSelector(".msg-user", { timeout: 5000 });
      const text = await page.$eval(".msg-user .msg-body", (el) => el.textContent.trim());
      assert(text === "hello there", "user message not rendered: " + text);
    });

    // ---- 9. streamed assistant reply ----
    await check("9. assistant reply streams in", async () => {
      await page.waitForFunction(
        () => {
          const el = document.querySelector(".msg-assistant .msg-body");
          return el && el.textContent.trim().length > 10 && !document.querySelector(".msg.streaming");
        },
        { timeout: 25000 }
      );
      const reply = await page.$eval(".msg-assistant .msg-body", (el) => el.textContent.trim());
      assert(reply.length > 10, "reply is too short: " + reply);
      const mode = await page.$eval(".msg-assistant .msg-mode", (el) => el.textContent.trim());
      assert(mode === "mock", "expected a mock label, saw " + mode);
    });

    // ---- 10. code blocks and copy button ----
    await check("10. code blocks render with a copy button", async () => {
      await page.evaluate(() => {
        localStorage.setItem(
          "revanth-one.conversation",
          JSON.stringify([
            {
              id: "code-1",
              role: "assistant",
              mode: "mock",
              at: Date.now(),
              content: "Here:\n```js\nconst x = 1;\n```\nDone.",
            },
          ])
        );
      });
      await page.reload({ waitUntil: "networkidle2" });
      await page.waitForSelector(".code-block", { timeout: 5000 });
      const block = await page.evaluate(() => ({
        pre: document.querySelectorAll(".msg-body pre").length,
        copy: Boolean(document.querySelector(".code-copy")),
        text: document.querySelector(".code-block code")?.textContent || "",
      }));
      assert(block.pre === 1, "expected one code block, saw " + block.pre);
      assert(block.copy, "copy button missing");
      assert(block.text.includes("const x = 1"), "code text wrong: " + block.text);
    });

    // ---- 11. settings page ----
    await page.goto(base + "/#/settings", { waitUntil: "networkidle2" });
    await check("11. settings page opens with its fields", async () => {
      await page.waitForSelector(".settings-page", { timeout: 5000 });
      const fields = await page.evaluate(() =>
        [...document.querySelectorAll(".field-label")].map((el) => el.textContent.trim())
      );
      assert(fields.some((f) => /Access token/i.test(f)), "access token field missing");
      assert(fields.some((f) => /language/i.test(f)), "language field missing");
    });

    // ---- 12. settings persist across a reload ----
    await check("12. a settings change persists", async () => {
      await page.select(".field select", "hi-IN");
      await new Promise((r) => setTimeout(r, 300));
      await page.reload({ waitUntil: "networkidle2" });
      await page.waitForSelector(".settings-page", { timeout: 5000 });
      const value = await page.$eval(".field select", (el) => el.value);
      assert(value === "hi-IN", "language did not persist, saw " + value);
      // put it back so later checks are not affected
      await page.select(".field select", "en-IN");
    });

    // ---- 13. memory: consent, save, list, delete ----
    await page.goto(base + "/#/memory", { waitUntil: "networkidle2" });
    await check("13. memory saves only with consent", async () => {
      await page.waitForSelector(".memory-form", { timeout: 5000 });

      // Without ticking the box, the save button is present but consent is required.
      await page.type(".memory-text", "The user prefers short answers");
      await page.click('.memory-form button[type="submit"]');
      await new Promise((r) => setTimeout(r, 400));
      const warned = await page.evaluate(() => document.body.innerText.includes("Tick the confirmation box"));
      assert(warned, "no consent warning shown");

      await page.click('.memory-form input[type="checkbox"]');
      await page.click('.memory-form button[type="submit"]');
      await page.waitForFunction(
        () => document.querySelectorAll(".memory-item").length === 1,
        { timeout: 8000 }
      );
      const text = await page.$eval(".memory-text-value", (el) => el.textContent);
      assert(/short answers/.test(text), "memory text wrong: " + text);
    });

    await check("14. memory can be deleted", async () => {
      await page.click(".memory-item-actions .text-btn.danger");
      await page.waitForFunction(
        () => document.querySelectorAll(".memory-item").length === 0,
        { timeout: 8000 }
      );
    });

    // ---- 15. mobile viewport ----
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await page.goto(base + "/#/chat", { waitUntil: "networkidle2" });
    await check("15. small viewport keeps the composer on screen", async () => {
      await new Promise((r) => setTimeout(r, 500));
      const state = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        bottom: Math.round(document.querySelector(".composer").getBoundingClientRect().bottom),
        height: window.innerHeight,
        docScroll: document.documentElement.scrollHeight,
      }));
      assert(!state.overflow, "horizontal overflow at 390px");
      assert(state.bottom <= state.height + 1, "composer below the fold: " + JSON.stringify(state));
      assert(state.docScroll <= state.height + 1, "the document scrolls: " + JSON.stringify(state));
    });

    await check("16. sidebar drawer opens and closes on Escape", async () => {
      await page.goto(base + "/#/dashboard", { waitUntil: "networkidle2" });
      await page.click(".menu-btn");
      await new Promise((r) => setTimeout(r, 350));
      const opened = await page.$eval(".sidebar", (el) => el.classList.contains("open"));
      await page.keyboard.press("Escape");
      await new Promise((r) => setTimeout(r, 350));
      const closed = await page.$eval(".sidebar", (el) => !el.classList.contains("open"));
      assert(opened && closed, "drawer did not open and close: " + opened + "/" + closed);
    });

    // ---- 17. one click pair must not send twice ----
    await page.setViewport({ width: 1280, height: 900 });
    await page.goto(base + "/#/chat", { waitUntil: "networkidle2" });
    await check("17. a double click sends only one message", async () => {
      await page.evaluate(() => localStorage.removeItem("revanth-one.conversation"));
      await page.reload({ waitUntil: "networkidle2" });
      await page.waitForSelector(".composer-input");
      await page.type(".composer-input", "double click test");
      await page.evaluate(() => {
        const button = document.querySelector(".send-btn");
        button.click();
        button.click();
      });
      await new Promise((r) => setTimeout(r, 3000));
      const counts = await page.evaluate(() => ({
        user: document.querySelectorAll(".msg-user").length,
        assistant: document.querySelectorAll(".msg-assistant").length,
      }));
      assert(counts.user === 1, "expected 1 user message, saw " + counts.user);
      assert(counts.assistant === 1, "expected 1 reply, saw " + counts.assistant);
    });

    // ---- 18. no console errors ----
    await check("18. no browser console errors", async () => {
      // A missing favicon or similar noise is filtered; real errors are not.
      const real = consoleErrors.filter((e) => !/favicon|DevTools/i.test(e));
      assert(real.length === 0, real.join(" | ").slice(0, 300));
    });
  } catch (err) {
    record("suite", false, err.message);
    console.error("\nserver log tail:\n" + serverLog.split("\n").slice(-15).join("\n"));
    try {
      if (browser) {
        const pages = await browser.pages();
        if (pages[0]) await pages[0].screenshot({ path: path.join(ARTIFACTS, "failure.png") });
        console.error("screenshot written to tests/browser/artifacts/failure.png");
      }
    } catch {
      /* best effort */
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.kill("SIGTERM");
    await new Promise((r) => setTimeout(r, 300));
    if (!server.killed) server.kill("SIGKILL");
    fs.rmSync(dataDir, { recursive: true, force: true });
  }

  const failed = results.filter((r) => !r.ok);
  console.log("");
  console.log(results.length + " checks, " + (results.length - failed.length) + " passed, " + failed.length + " failed");
  process.exit(failed.length ? 1 : 0);
})();
