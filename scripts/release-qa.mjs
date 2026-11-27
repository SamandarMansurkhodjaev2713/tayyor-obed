import assert from "node:assert/strict";
import { chromium, devices, firefox, webkit } from "playwright";

const site = process.env.QA_SITE_URL ?? "http://127.0.0.1:4173/tayyor-obed/";
const siteOrigin = new URL(site).origin;
const formPath = "form[method=post]";
const receipt = "27.11.2026|12:00\nИМЯ - Тестовая заявка\nНОМЕР 1 - +998 00 000-00-00\nНОМЕР 2 - —\nСКОЛЬКО ПОРЦИЙ - 10\nНазвание компании/если есть - —";
const checks = [
  [429, { ok: false, errorCode: "rateLimited" }, /Слишком много попыток/],
  [503, { ok: false, errorCode: "saveUnavailable" }, /Не удалось сохранить/],
  [202, { ok: false, errorCode: "deliveryPending", delivery: "pending" }, /ждём подтверждения/],
  [202, { ok: false, errorCode: "deliveryNeedsReview", delivery: "uncertain" }, /доставка пока не подтверждена/],
  [200, { ok: true, id: "mock", formatted: receipt }, /Не удалось получить подтверждение/],
];

async function browserCheck(engine, width) {
  const browser = await engine.launch();
  try {
    const offline = await browser.newContext({ javaScriptEnabled: false, viewport: { width, height: 844 } });
    const noScript = await offline.newPage();
    const nativePosts = [];
    noScript.on("request", req => { if (req.method() !== "GET") nativePosts.push(req.method()); });
    await noScript.goto(site, { waitUntil: "load" });
    assert.equal(await noScript.locator(formPath).getAttribute("inert"), "", engine.name());
    assert.equal(await noScript.locator("button[type=submit]").isDisabled(), true, engine.name());
    assert.equal(await noScript.locator("noscript a[href='tel:+998991300220']").isVisible(), true, engine.name());
    await noScript.keyboard.press("Enter");
    assert.equal(noScript.url(), site);
    assert.deepEqual(nativePosts, []);
    await offline.close();

    const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: "reduce" });
    const page = await context.newPage();
    const errors = [];
    const brokenAssets = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("response", response => {
      if (response.url().startsWith(siteOrigin) && response.status() >= 400 && !response.url().endsWith("/api/leads")) {
        brokenAssets.push(response.status() + " " + response.url());
      }
    });
    let answer;
    const sent = [];
    await context.route("**/api/leads", async route => {
      const headers = { "Access-Control-Allow-Origin": siteOrigin, "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Allow-Methods": "POST" };
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
      sent.push(route.request().postDataJSON());
      const [status, json] = await answer;
      await route.fulfill({ status, json, headers });
    });

    for (const [locale, path] of [["ru", ""], ["uz", "uz/"]]) {
      const navigation = await page.goto(new URL(path, site).href, { waitUntil: "networkidle" });
      assert.equal(navigation.status(), 200);
      assert.equal(await page.locator("html").getAttribute("lang"), locale);
      await page.locator(formPath + ":not([inert])").waitFor();
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
      assert.equal(await page.evaluate(() => [...document.fonts].some(f => f.family === "Onest" && f.status === "loaded")), true);
      assert.equal(await page.locator(".nav-phone").getAttribute("href"), "tel:+998991300220");
      assert.equal(await page.locator(".footer-contact-links a[href^='https://t.me/']").count(), 2);
      await page.locator(".gallery-controls button").nth(1).click();
      assert.equal(await page.locator(".gallery-controls button").nth(1).getAttribute("aria-pressed"), "true");
      await page.locator(".gallery-photo.is-current").evaluate(img => img.decode());
    }

    await page.locator(".language-switch [hreflang=ru]").click();
    await page.locator("#field-name").fill("Тестовое Имя");
    const phone = page.locator("#field-phone1");
    await phone.fill("+998 (00) 000-00-00");
    await phone.press("Home");
    for (let i = 0; i < 4; i++) await phone.press("ArrowRight");
    await phone.press("Delete");
    await phone.press("1");
    assert.equal(await phone.inputValue(), "000010000");
    await phone.press("Backspace");
    await phone.press("0");
    assert.equal(await phone.inputValue(), "000000000");
    await page.locator("#field-phone2").fill("+99899");
    const submit = page.locator("button[type=submit]");
    await submit.click();
    await page.locator("#field-phone2:focus").waitFor();
    assert.equal(sent.length, 0);
    await page.locator(".phone-clear").click();
    for (const [status, payload, message] of checks) {
      answer = [status, payload];
      await submit.click();
      await page.locator(".submit-error").waitFor();
      assert.match(await page.locator(".submit-error").textContent(), message);
      assert.equal(await page.locator("#field-name").inputValue(), "Тестовое Имя");
      assert.equal(await page.locator(".receipt-success").count(), 0);
    }
    assert.equal(new Set(sent.map(payload => payload.clientRequestId)).size, 1);

    let resolveDelivery;
    answer = new Promise(resolve => { resolveDelivery = resolve; });
    const posted = page.waitForRequest(request => request.url().endsWith("/api/leads") && request.method() === "POST");
    await submit.click();
    await posted;
    assert.equal(await submit.isDisabled(), true);
    const box = await submit.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.locator(".language-switch [hreflang=uz]").click();
    assert.equal(await submit.isDisabled(), true);
    await page.keyboard.press("Enter");
    resolveDelivery([200, { ok: true, delivery: "delivered", id: "mock", formatted: receipt }]);
    await page.locator(".receipt-success h3:focus").waitFor();
    assert.equal(await page.locator(".receipt-data").textContent(), receipt);
    assert.equal(await page.locator("html").getAttribute("lang"), "uz");
    assert.equal(sent.length, checks.length + 1);
    assert.equal(new Set(sent.map(payload => payload.clientRequestId)).size, 1);
    await page.locator(".new-order").click();
    assert.equal(await page.locator("#field-name").inputValue(), "");
    assert.deepEqual(errors, []);
    assert.deepEqual(brokenAssets, []);
  } finally {
    await browser.close();
  }
}

async function touchCheck() {
  const browser = await webkit.launch();
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"], reducedMotion: "reduce" });
    const page = await context.newPage();
    let attempts = 0;
    await context.route("**/api/leads", route => { attempts++; return route.abort(); });
    await page.goto(site, { waitUntil: "networkidle" });
    await page.locator(formPath + ":not([inert])").waitFor();
    await page.locator("#field-name").fill("Тест");
    await page.locator("#field-phone1").fill("+998000000000");
    await page.locator("#field-phone2").fill("+99899");
    await page.locator("button[type=submit]").tap();
    await page.locator("#field-phone2:focus").waitFor();
    assert.equal(attempts, 0);
    console.log("iPhone/WebKit touch: one tap validates incomplete phone and focuses it");
  } finally {
    await browser.close();
  }
}

const desktopChecks = [[chromium, 320], [firefox, 1280], [webkit, 390]].map(async ([engine, width]) => {
  await browserCheck(engine, width);
  console.log(engine.name(), width, "RU/UZ, no JavaScript, assets, Telegram failure states and recovery: passed");
});
const results = await Promise.allSettled([...desktopChecks, touchCheck()]);
const failures = results.filter(result => result.status === "rejected").map(result => result.reason);
if (failures.length) throw new AggregateError(failures, "Release browser checks failed");
