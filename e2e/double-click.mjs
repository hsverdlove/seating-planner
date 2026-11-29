/**
 * Real mouse double-clicks against the built app.
 * Synthetic dblclick events miss the bug: pointer capture retargets the
 * browser's dblclick onto the svg, so the chair is no longer the target.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { execSync } from "node:child_process";
import puppeteer from "puppeteer-core";

const PORT = 4174;
const BASE = `http://127.0.0.1:${PORT}/seating-planner/`;

function chromePath() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const candidates = [
    "/opt/google/chrome/chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ];
  for (const candidate of candidates) if (existsSync(candidate)) return candidate;
  const found = execSync("command -v google-chrome || command -v google-chrome-stable || command -v chromium || true", {
    encoding: "utf8",
  }).trim();
  if (found) return found;
  throw new Error("Chrome not found. Set CHROME_PATH.");
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function centerOf(page, selector) {
  const box = await page.$eval(selector, (node) => {
    const rect = node.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, w: rect.width };
  });
  assert(box.w > 2, `No clickable box for ${selector}`);
  return box;
}

async function realDoubleClick(page, selector) {
  const box = await centerOf(page, selector);
  await page.mouse.click(box.x, box.y, { count: 2, delay: 40 });
}

const preview = spawn("npx", ["vite", "preview", "--host", "127.0.0.1", "--port", String(PORT), "--strictPort"], {
  stdio: "ignore",
});

try {
  const browser = await puppeteer.launch({
    executablePath: chromePath(),
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  let ready = false;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await page.goto(BASE, { waitUntil: "networkidle0" });
      if (response && response.ok()) {
        ready = true;
        break;
      }
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  assert(ready, "Preview server did not start");

  await page.evaluate(
    () =>
      new Promise((resolve) => {
        const request = indexedDB.deleteDatabase("seating-planner");
        request.onsuccess = () => resolve();
        request.onerror = () => resolve();
      }),
  );
  await page.reload({ waitUntil: "networkidle0" });

  await page.click("button[aria-label='Assign seats']");
  await page.click("button[aria-label='Hide properties']");
  await realDoubleClick(page, "g[data-id='table-1'] .table-top");
  await page.waitForFunction(
    () => !document.querySelector("aside.properties").classList.contains("collapsed") && document.body.innerText.includes("Table 1"),
    { timeout: 2000 },
  );

  await page.click("button[aria-label='Hide properties']");
  const input = await page.$("#guest-csv-menu");
  await input.uploadFile(new URL("../samples/guests.csv", import.meta.url).pathname);
  await page.waitForSelector(".modal button.primary");
  await page.$eval(".modal button.primary", (button) => button.click());
  await page.waitForFunction(() => document.querySelectorAll(".guest-row").length >= 7);

  await realDoubleClick(page, "g[data-id='table-5'][data-chair='0']");
  await page.waitForSelector("[aria-label='Group']", { timeout: 2000 });
  const groupName = await page.$eval("[aria-label='Group name']", (node) => node.value);
  assert(groupName.includes("Smith"), `Assign mode: occupied chair opened ${groupName || "an empty dialog"}`);

  await page.evaluate(() => {
    [...document.querySelectorAll("[aria-label='Group'] button")].find((button) => button.textContent.trim() === "Close")?.click();
  });
  await page.waitForFunction(() => !document.querySelector("[aria-label='Group']"));

  await page.click("button[aria-label='Select']");
  if (await page.$("button[aria-label='Hide properties']")) await page.click("button[aria-label='Hide properties']");
  await realDoubleClick(page, "g[data-id='table-8'] .table-top");
  await page.waitForFunction(() => document.body.innerText.includes("Table 8"), { timeout: 2000 });
  assert(
    await page.$eval("aside.properties", (node) => !node.classList.contains("collapsed")),
    "Select mode: double-clicking a table did not open the properties pane",
  );

  await page.click("button[aria-label='Hide properties']");
  await page.click("button[aria-label='Pan']");
  await realDoubleClick(page, "g[data-id='table-3'] .table-top");
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert(
    await page.$eval("aside.properties", (node) => node.classList.contains("collapsed")),
    "Pan mode should not open the properties pane",
  );

  console.log("double-click e2e passed");
  await browser.close();
} finally {
  preview.kill("SIGTERM");
}
