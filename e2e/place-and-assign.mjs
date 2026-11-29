/**
 * Real mouse clicks: placing while locked, and Select-mode chair double-click.
 * Locked placement used to show "Click the plan to place it" and then ignore the click.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { execSync } from "node:child_process";
import puppeteer from "puppeteer-core";

const PORT = 4175;
const BASE = `http://127.0.0.1:${PORT}/seating-planner/`;

const PLACE_ITEMS = [
  "Round table",
  "Oval table",
  "Rectangular table",
  "Head table",
  "Round dance floor",
  "Rectangular dance floor",
  "Stage from 4×4 decks",
  "Stage rectangle",
  "Bar",
  "Door",
  "Window",
  "Pillar",
  "Text label",
  "Wall",
];

function chromePath() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  for (const candidate of ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium"]) {
    if (existsSync(candidate)) return candidate;
  }
  const found = execSync("command -v google-chrome || command -v google-chrome-stable || command -v chromium || true", {
    encoding: "utf8",
  }).trim();
  if (found) return found;
  throw new Error("Chrome not found. Set CHROME_PATH.");
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function objectIds(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll("svg [data-id]")]
      .filter((node) => !node.hasAttribute("data-chair") && !node.hasAttribute("data-handle") && !node.hasAttribute("data-vertex"))
      .map((node) => node.getAttribute("data-id")),
  );
}

async function chooseAdd(page, label) {
  await page.click("button[aria-label='Add']");
  await page.waitForSelector(".menu-pop");
  const clicked = await page.evaluate((label) => {
    const button = [...document.querySelectorAll(".menu-pop button")].find((node) => node.textContent.includes(label));
    button?.click();
    return Boolean(button);
  }, label);
  assert(clicked, `Add menu is missing ${label}`);
  await page.waitForFunction(() => !document.querySelector(".menu-pop"));
  await page.waitForSelector(".mode-banner");
}

async function spot(page, kind) {
  const point = await page.evaluate((kind) => {
    const svg = document.querySelector("svg.floor-svg").getBoundingClientRect();
    for (let y = svg.top + 30; y < svg.bottom - 30; y += 18) {
      for (let x = svg.left + 30; x < svg.right - 30; x += 18) {
        const top = document.elementFromPoint(x, y);
        if (!top || !top.closest("svg.floor-svg")) continue;
        const id = top.closest("[data-id]")?.getAttribute("data-id") ?? "";
        if (kind === "empty" && (id === "" || id === "boundary")) return { x, y };
        if (kind === "over" && top.closest(".table-top")) return { x, y };
      }
    }
    return null;
  }, kind);
  assert(point, `No ${kind} spot on the plan`);
  return point;
}

async function placeOne(page, label, kind) {
  const before = new Set(await objectIds(page));
  await chooseAdd(page, label);
  const first = await spot(page, kind);
  await page.mouse.click(first.x, first.y);
  if (label === "Wall") {
    await page.waitForFunction(() => document.querySelector(".mode-banner")?.textContent.includes("then the end"));
    const second = await spot(page, kind === "empty" ? "over" : "empty");
    await page.mouse.click(second.x + 12, second.y + 12);
  }
  await page.waitForFunction(() => !document.querySelector(".mode-banner"), { timeout: 2000 });
  const after = await objectIds(page);
  const added = after.filter((id) => !before.has(id));
  assert(added.length >= 1, `${label} on ${kind} did not add an object`);
  const assignOn = await page.$eval("button[aria-label='Assign seats']", (button) => button.className.includes("active"));
  assert(!assignOn, `${label} stayed in Assign mode after it was placed`);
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

  await page.click("button[aria-label='Menu']");
  await page.waitForSelector(".menu-pop");
  await page.evaluate(() => [...document.querySelectorAll(".menu-pop button")].find((button) => button.textContent.trim() === "Settings")?.click());
  await page.waitForSelector("#settings-title");
  await page.evaluate(() => {
    const label = [...document.querySelectorAll(".modal label")].find((node) => node.textContent.includes("Lock layout"));
    const box = label.querySelector("input");
    if (!box.checked) box.click();
  });
  await page.evaluate(() => [...document.querySelectorAll(".modal button")].find((button) => button.textContent.trim() === "Close")?.click());
  await page.waitForFunction(() => !document.querySelector(".modal"));

  assert(
    await page.$eval("button[aria-label='Assign seats']", (button) => button.className.includes("active")),
    "Locking the layout did not switch to Assign mode",
  );
  assert((await page.$(".mode-banner")) === null, "Assign mode is still showing a help banner");
  assert((await page.$("button.banner-exit")) === null, "Assign mode is still showing a close button");
  await page.keyboard.press("Escape");
  assert(
    await page.$eval("button[aria-label='Assign seats']", (button) => button.className.includes("active")),
    "Escape left Assign mode",
  );

  const input = await page.$("#guest-csv-menu");
  await input.uploadFile(new URL("../samples/guests.csv", import.meta.url).pathname);
  await page.waitForSelector(".modal button.primary");
  await page.$eval(".modal button.primary", (button) => button.click());
  await page.waitForFunction(() => document.querySelectorAll(".guest-row").length >= 7);
  await page.click("button[aria-label='Select']");

  const chair = await page.evaluate(() => {
    const node = document.querySelector("g[data-id='table-5'][data-chair='0']");
    const rect = node.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  });
  // A real double-click wobbles a few pixels. In Select mode that used to drag the table.
  await page.mouse.move(chair.x, chair.y);
  await page.mouse.down();
  await page.mouse.move(chair.x + 4, chair.y + 2);
  await page.mouse.up();
  await page.mouse.move(chair.x + 4, chair.y + 2);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForSelector("[aria-label='Group']", { timeout: 2000 });
  const name = await page.$eval("[aria-label='Group name']", (node) => node.value);
  assert(name.length > 0, "Select mode double-click on an occupied chair did not open the group");
  await page.evaluate(() => [...document.querySelectorAll("[aria-label='Group'] button")].find((button) => button.textContent.trim() === "Close")?.click());
  await page.waitForFunction(() => !document.querySelector("[aria-label='Group']"));

  await page.click("button[aria-label='Assign seats']");
  await page.mouse.click(chair.x, chair.y, { count: 2, delay: 40 });
  await page.waitForSelector("[aria-label='Group']", { timeout: 2000 });
  assert(
    await page.$eval("button[aria-label='Assign seats']", (button) => button.className.includes("active")),
    "Opening a group left Assign mode",
  );
  await page.evaluate(() => [...document.querySelectorAll("[aria-label='Group'] button")].find((button) => button.textContent.trim() === "Close")?.click());
  await page.waitForFunction(() => !document.querySelector("[aria-label='Group']"));

  for (const label of PLACE_ITEMS) {
    await page.click("button[aria-label='Assign seats']");
    await placeOne(page, label, "empty");
    await page.click("button[aria-label='Assign seats']");
    await placeOne(page, label, "over");
    await page.click("button[aria-label='Select']");
    await placeOne(page, label, "empty");
    await page.click("button[aria-label='Select']");
    await placeOne(page, label, "over");
  }

  console.log("place and assign e2e passed");
  await browser.close();
} finally {
  preview.kill("SIGTERM");
}
