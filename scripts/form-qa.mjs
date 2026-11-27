import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

const site = process.env.QA_SITE_URL ?? "https://samandarmansurkhodjaev2713.github.io/tayyor-obed/";
const endpoint = process.env.QA_API_URL;
const output = process.env.QA_OUTPUT_DIR ?? ".qa/production";
const replayId = process.env.QA_REPLAY_CLIENT_REQUEST_ID;
if (!endpoint || process.env.QA_ALLOW_TELEGRAM_TEST !== "yes") {
  throw new Error("Set QA_API_URL and QA_ALLOW_TELEGRAM_TEST=yes for the agreed test group");
}
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 390, height: 844 }, reducedMotion: "reduce", permissions: ["clipboard-read", "clipboard-write"],
});
const page = await context.newPage();
const consoleErrors = [];
const requests = [];
let failOnce = false;
page.on("pageerror", error => consoleErrors.push(error.message));
page.on("console", message => {
  if (message.type() === "error" && !message.text().includes("net::ERR_FAILED")) consoleErrors.push(message.text());
});
await page.route(endpoint, async route => {
  if (route.request().method() === "POST") {
    requests.push(route.request().postDataJSON());
    if (failOnce) {
      failOnce = false;
      return route.abort("failed");
    }
    if (replayId) return route.continue({ postData: { ...requests.at(-1), clientRequestId: replayId } });
  }
  return route.continue();
});

try {
  const response = await page.goto(new URL("uz/", site).href, { waitUntil: "networkidle" });
  assert.equal(response.status(), 200);
  assert.equal(await page.locator("html").getAttribute("lang"), "uz");
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), new URL("uz/", site).href);
  const submit = page.locator("button[type=submit]");
  await submit.click();
  await page.locator("#field-name:focus").waitFor();
  const name = page.locator("#field-name");
  const phone = page.locator("#field-phone1");
  const secondary = page.locator("#field-phone2");
  const count = page.locator("#field-portions");
  const summary = page.locator(".order-summary");
  await name.fill("Тест2");
  await phone.click();
  assert.match(await page.locator("#error-name").textContent(), /raqam/);
  for (const value of ["0", "-1", "3.5"]) {
    await count.fill(value);
    assert.equal(await count.inputValue(), value);
    assert.equal(await summary.locator(".total-value").textContent(), "—");
  }
  for (const value of ["1", "9", "10"]) {
    await count.fill(value);
    const expected = new Intl.NumberFormat("ru-RU").format(Number(value) * 45_000);
    assert.match(await summary.locator(".total-value").textContent(), new RegExp(expected));
    assert.equal(await summary.locator(".delivery-note.is-free").count(), value === "10" ? 1 : 0);
  }
  await name.fill("Тестовая заявка сайт");
  await phone.click();
  await page.evaluate(() => navigator.clipboard.writeText("+998 (00) 000-00-00"));
  await page.keyboard.press("Control+v");
  assert.equal(await phone.inputValue(), "000000000");
  await phone.press("Home");
  await phone.press("Delete");
  await phone.press("0");
  assert.equal(await phone.inputValue(), "000000000");
  await secondary.fill("+998 (00) 000-00-01");
  await page.locator(".phone-clear").click();
  assert.equal(await secondary.inputValue(), "");
  await page.locator("#field-company").fill("Проверка формы GitHub Pages");
  await page.locator(".gallery-controls button").nth(1).click();

  failOnce = true;
  await submit.click();
  await page.locator(".submit-error").waitFor();
  assert.match(await page.locator(".submit-error").textContent(), /Serverdan javob kelmadi/);
  assert.equal(await name.inputValue(), "Тестовая заявка сайт");
  await page.locator('.language-switch [hreflang="ru"]').click();
  assert.equal(await page.locator("html").getAttribute("lang"), "ru");
  assert.match(await page.locator(".submit-error").textContent(), /Нет ответа от сервера/);
  assert.equal(await page.locator(".gallery-controls button").nth(1).getAttribute("aria-pressed"), "true");
  assert.equal(await count.inputValue(), "10");

  const delivery = page.waitForResponse(r => r.url() === endpoint && r.request().method() === "POST");
  await submit.click();
  const accepted = await delivery;
  assert.equal(accepted.status(), 200);
  const body = await accepted.json();
  assert.equal(body.delivery, "delivered");
  assert.equal(requests.length, 2);
  assert.equal(requests[0].clientRequestId, requests[1].clientRequestId);
  assert.equal(requests[0].locale, "uz");
  assert.equal(requests[1].locale, "ru");

  await page.locator(".receipt-success h3:focus").waitFor();
  assert.equal(await page.locator(".receipt-data").textContent(), body.formatted);
  await page.locator(".receipt-actions button").click();
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  assert.equal(clipboard.replace(/\r\n/g, "\n"), body.formatted);
  await page.screenshot({ path: join(output, "delivered-ru.png"), fullPage: true });
  await page.locator('.language-switch [hreflang="uz"]').click();
  assert.equal(await page.locator(".receipt-data").textContent(), body.formatted);
  await page.screenshot({ path: join(output, "delivered-uz.png"), fullPage: true });
  await page.locator(".new-order").click();
  assert.equal(await name.inputValue(), "");
  assert.equal(await count.inputValue(), "10");
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await page.locator("html").getAttribute("lang"), "uz");
  assert.deepEqual(consoleErrors, []);
  console.log("Live browser test: delivered, clipboard confirmed, draft preserved during network failure and language switch");
} finally {
  await browser.close();
}
