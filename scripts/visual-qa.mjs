import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium, devices, webkit } from "playwright";
import pixelmatch from "pixelmatch";
import pngjs from "pngjs";

const { PNG } = pngjs;
const root = process.env.QA_SITE_URL ?? "http://127.0.0.1:4173/tayyor-obed/";
const reference = "https://tayyor-obed.majorquail512.chatgpt.site/";
const output = process.env.QA_OUTPUT_DIR ?? ".qa";
const widths = process.env.QA_WIDTHS ? process.env.QA_WIDTHS.split(",").map(Number) : [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920];
const cards = {
  header: ".site-header", hero: ".hero", gallery: ".meal-gallery", lunch: ".meal-composition",
  delivery: "#delivery", form: ".order-ticket", footer: ".site-footer",
};
const fixture = [
  "27.11.2026|12:00", "ИМЯ - O‘tkir Тест", "НОМЕР 1 - +998 99 000-00-01", "НОМЕР 2 - —",
  "СКОЛЬКО ПОРЦИЙ - 10", "Название компании/если есть - QA",
].join("\n");
await mkdir(output, { recursive: true });

async function ready(page, url) {
  await page.goto(url, { waitUntil: "networkidle" });
  await page.locator("#hero-heading").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.locator(".gallery-photo.is-current").evaluate(img => img.decode());
}

async function mobileDock(page, visible) {
  await page.waitForFunction(expected => document.querySelector(".mobile-order-dock").classList.contains("is-visible") === expected, visible);
}

async function captureTicket(page, path) {
  // Crop before the sticky header can overlap a ticket taller than the viewport.
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForFunction(() => scrollY === 0);
  const box = await page.locator(".order-ticket").boundingBox();
  const fullPage = PNG.sync.read(await page.screenshot({ fullPage: true }));
  const image = new PNG({ width: Math.ceil(box.width), height: Math.ceil(box.height) });
  PNG.bitblt(fullPage, image, Math.floor(box.x), Math.floor(box.y), image.width, image.height, 0, 0);
  const png = PNG.sync.write(image);
  await writeFile(path, png);
  return png;
}

async function capture(context, url, prefix) {
  const page = await context.newPage();
  const problems = [];
  page.on("pageerror", error => problems.push(error.message));
  page.on("console", msg => { if (msg.type() === "error") problems.push(msg.text()); });
  const recorded = [];
  await page.route("**/api/{applications,leads}", async route => {
    recorded.push(route.request().postDataJSON());
    await route.fulfill({ json: { ok: true, id: "local-qa", delivery: "delivered", formatted: fixture } });
  });
  try {
    await ready(page, url);
    const data = await page.evaluate(selectors => {
      const boxes = Object.fromEntries(Object.entries(selectors).map(([key, selector]) => {
        const element = document.querySelector(selector);
        const { x, y, width, height } = element.getBoundingClientRect();
        return [key, { x, y, width, height }];
      }));
      return {
        boxes, language: document.documentElement.lang, viewport: innerWidth,
        overflow: document.documentElement.scrollWidth - innerWidth,
        colors: Object.fromEntries(["--red", "--cream", "--ink"].map(key =>
          [key, getComputedStyle(document.documentElement).getPropertyValue(key).trim()])),
        font: getComputedStyle(document.querySelector("h1")).fontFamily,
        loadedOnest: [...document.fonts].some(font => font.family === "Onest" && font.status === "loaded"),
        ctaHasIcon: !!document.querySelector(".hero-actions .button svg"),
        brokenImages: [...document.images].filter(img => img.complete && !img.naturalWidth).length,
      };
    }, cards);
    assert.equal(data.overflow, 0, prefix);
    assert.equal(data.loadedOnest, true, prefix);
    assert.equal(data.ctaHasIcon, false, prefix);
    assert.equal(data.brokenImages, 0, prefix);
    const states = {};
    states.page = await page.screenshot({ path: join(output, prefix + "-page.png"), fullPage: true });
    states.hero = await page.screenshot({ path: join(output, prefix + "-hero.png") });
    const menu = page.locator(".menu-toggle");
    if (await menu.isVisible()) {
      await menu.click();
      await page.locator("#mobile-navigation.is-open").waitFor();
      states.menu = await page.screenshot({ path: join(output, prefix + "-menu.png") });
      await page.keyboard.press("Escape");
      await page.locator("#mobile-navigation:not(.is-open)").waitFor({ state: "attached" });
      if (data.viewport <= 640) {
        await page.evaluate(() => {
          const actionBottom = document.querySelector(".hero-actions .button").getBoundingClientRect().bottom;
          const headerBottom = document.querySelector(".site-header").getBoundingClientRect().bottom;
          scrollBy(0, actionBottom - headerBottom + 8);
        });
        await mobileDock(page, true);
        await page.locator(".mobile-order-dock a").click();
        await mobileDock(page, false);
      }
    }
    await page.locator(".gallery-controls button").nth(1).click();
    await page.locator(".gallery-photo.is-current").evaluate(img => img.decode());
    states.packaging = await page.locator(".meal-gallery").screenshot({ path: join(output, prefix + "-packaging.png") });
    await page.locator("button[type=submit]").click();
    await page.locator("#error-name").waitFor();
    await page.locator("#field-name:focus").waitFor();
    states.errors = await captureTicket(page, join(output, prefix + "-errors.png"));
    await page.locator("#field-name").fill("O‘tkir Тест");
    await page.locator("#field-phone1").fill("+998 (99) 000-00-01");
    await page.locator("#field-company").fill("QA");
    const other = data.language === "ru" ? "uz" : "ru";
    const initialHash = new URL(page.url()).hash;
    await page.locator(`.language-switch [hreflang=${other}]`).click();
    assert.equal(await page.locator("html").getAttribute("lang"), other);
    assert.equal(await page.locator("#field-name").inputValue(), "O‘tkir Тест");
    assert.equal(await page.locator(".gallery-controls button").nth(1).getAttribute("aria-pressed"), "true");
    assert.equal(new URL(page.url()).hash, initialHash);
    states.language = await page.locator(".site-header").screenshot({ path: join(output, prefix + "-language.png") });
    await page.locator(`.language-switch [hreflang=${data.language}]`).click();
    await page.locator("button[type=submit]").click();
    await page.locator(".receipt-success h3:focus").waitFor();
    assert.equal(await page.locator(".receipt-data").textContent(), fixture);
    if (prefix.startsWith("local")) {
      assert.equal(recorded.length, 1);
      assert.equal(recorded[0].locale, data.language);
      assert.match(recorded[0].clientRequestId, /^[0-9a-f-]{36}$/i);
    }
    states.receipt = await captureTicket(page, join(output, prefix + "-receipt.png"));
    await page.locator(".new-order").click();
    assert.equal(await page.locator("#field-name").inputValue(), "");
    assert.equal(await page.locator("#field-portions").inputValue(), "10");
    if (prefix.startsWith("local")) assert.deepEqual(problems, []);
    return { data, states, problems };
  } finally {
    await page.close();
  }
}

function countDiff(left, right, box) {
  const a = PNG.sync.read(left);
  const b = PNG.sync.read(right);
  if (!box && (a.width !== b.width || a.height !== b.height)) {
    return { sizeA: [a.width, a.height], sizeB: [b.width, b.height] };
  }
  const x = Math.max(0, Math.floor(box?.x ?? 0));
  const y = Math.max(0, Math.floor(box?.y ?? 0));
  const width = Math.min(Math.ceil(box?.width ?? a.width), a.width - x, b.width - x);
  const height = Math.min(Math.ceil(box?.height ?? a.height), a.height - y, b.height - y);
  const crop = source => {
    const target = new PNG({ width, height });
    PNG.bitblt(source, target, x, y, width, height, 0, 0);
    return target.data;
  };
  const different = pixelmatch(crop(a), crop(b), null, width, height, { threshold: 0.1 });
  return { different, pixels: width * height };
}

const browser = await chromium.launch();
const results = [];
try {
  for (const width of widths) {
    const height = width < 780 ? 844 : 960;
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce" });
    try {
      for (const locale of ["ru", "uz"]) {
        const base = width + "-" + locale;
        const remoteUrl = new URL(locale === "uz" ? "uz" : "", reference).href;
        const localUrl = new URL(locale === "uz" ? "uz/" : "", root).href;
        const remote = await capture(context, remoteUrl, "v6-" + base);
        const local = await capture(context, localUrl, "local-" + base);
        assert.equal(local.data.language, locale);
        assert.deepEqual(local.data, remote.data, base + " geometry");
        const sections = Object.fromEntries(Object.entries(remote.data.boxes)
          .map(([key, box]) => [key, countDiff(remote.states.page, local.states.page, box)]));
        const states = Object.fromEntries(Object.keys(remote.states)
          .map(key => [key, countDiff(remote.states[key], local.states[key])]));
        const row = { width, height, locale, font: local.data.font, sections, states, originalConsole: remote.problems };
        results.push(row);
        console.log(width, locale, JSON.stringify(states));
      }
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
  await writeFile(join(output, "comparisons.json"), JSON.stringify(results, null, 2));
}

for (const [engine, deviceName] of [[chromium, "Pixel 7"], [webkit, "iPhone 13"]]) {
  const mobile = await engine.launch();
  try {
    for (const landscape of [false, true]) {
      const device = devices[deviceName];
      const viewport = landscape ? { width: device.viewport.height, height: device.viewport.width } : device.viewport;
      const context = await mobile.newContext({ ...device, viewport, reducedMotion: "no-preference" });
      const page = await context.newPage();
      try {
        await ready(page, new URL("uz/", root).href);
        const geometry = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - innerWidth,
          motion: getComputedStyle(document.querySelector(".gallery-photos")).animationName,
        }));
        assert.equal(geometry.overflow, 0, deviceName);
        assert.notEqual(geometry.motion, "none", deviceName);
        const menu = page.locator(".menu-toggle");
        await menu.tap();
        await page.locator("#mobile-navigation.is-open").waitFor();
        await page.screenshot({ path: join(output, `device-${deviceName.replaceAll(" ", "-")}-${landscape ? "landscape" : "portrait"}.png`) });
        await page.locator("#mobile-navigation a[href='#order']").tap();
        await page.waitForFunction(() => location.hash === "#order");
        await page.locator("#mobile-navigation:not(.is-open)").waitFor({ state: "attached" });
        await mobileDock(page, false);
        assert.equal(await page.locator("#field-phone1").getAttribute("inputmode"), "tel");
        console.log(deviceName, landscape ? "landscape" : "portrait", "passed");
      } finally {
        await context.close();
      }
    }
  } finally {
    await mobile.close();
  }
}
