import { mkdir, readFile, writeFile } from "node:fs/promises";
import { renderToString } from "react-dom/server";
import Landing from "../app/landing";
import { landingCopy } from "../lib/landing-copy";
import { siteUrl, type Locale } from "../lib/locale";

const template = await readFile("dist/index.html", "utf8");
const escape = (value: string) => value.replace(/[&<>"']/g, char =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!,
);
const meta = (name: string, value: string, attribute = "name") =>
  `<meta ${attribute}="${name}" content="${escape(value)}">`;
const og = (name: string, value: string) => meta(`og:${name}`, value, "property");

await mkdir("dist/uz", { recursive: true });
for (const locale of ["ru", "uz"] as const) {
  const copy = landingCopy[locale].meta;
  const canonical = siteUrl(locale);
  const rootUrl = siteUrl("ru");
  if (canonical && new URL(canonical).protocol !== "https:") throw new Error("VITE_SITE_URL must use HTTPS");
  const alternates: Locale[] = ["ru", "uz"];
  const metadata = [
    `<title>${escape(copy.title)}</title>`,
    meta("description", copy.description),
    og("title", copy.title),
    og("description", copy.description),
    og("locale", copy.ogLocale),
    og("locale:alternate", landingCopy[locale === "ru" ? "uz" : "ru"].meta.ogLocale),
    og("type", "website"),
    og("image:width", "1244"),
    og("image:height", "1600"),
    og("image:alt", copy.imageAlt),
    meta("twitter:card", "summary_large_image"),
    meta("twitter:title", copy.title),
    meta("twitter:description", copy.description),
    meta("twitter:image:alt", copy.imageAlt),
  ];
  if (canonical && rootUrl) {
    const socialImage = `${rootUrl}images/lunch-red-table.webp`;
    metadata.push(
      `<link rel="canonical" href="${escape(canonical)}">`,
      ...alternates.map(language => `<link rel="alternate" hreflang="${language}" href="${escape(siteUrl(language)!)}">`),
      `<link rel="alternate" hreflang="x-default" href="${escape(rootUrl)}">`,
      og("url", canonical),
      og("image", socialImage),
      meta("twitter:image", socialImage),
    );
  }
  const html = template.replace('lang="ru"', `lang="${locale}"`)
    .replace("<!-- site-metadata -->", () => metadata.join("\n    "))
    .replace("<!-- site-markup -->", () => renderToString(<Landing initialLocale={locale} />));
  await writeFile(locale === "uz" ? "dist/uz/index.html" : "dist/index.html", html);
}
