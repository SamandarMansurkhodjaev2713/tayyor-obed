export type Locale = "ru" | "uz";

export function localePath(locale: Locale): string {
  return `${import.meta.env.BASE_URL}${locale === "uz" ? "uz/" : ""}`;
}

export function localeFromPath(pathname: string): Locale | null {
  const normalized = pathname.replace(/\/index\.html$/, "/").replace(/\/$/, "");
  if (normalized === localePath("ru").slice(0, -1)) return "ru";
  if (normalized === localePath("uz").slice(0, -1)) return "uz";
  return null;
}

export function siteUrl(locale: Locale, fallbackOrigin?: string): string | undefined {
  const site = import.meta.env.VITE_SITE_URL;
  if (site) {
    const path = site.replace(/\/+$/, "");
    return locale === "uz" ? `${path}/uz/` : `${path}/`;
  }
  if (fallbackOrigin) return new URL(localePath(locale), fallbackOrigin).href;
}
