import { createRoot, hydrateRoot } from "react-dom/client";
import Landing from "./landing";
import { localeFromPath } from "../lib/locale";
import "./globals.css";

const root = document.getElementById("root")!;
const locale = localeFromPath(window.location.pathname) ?? "ru";
const page = <Landing initialLocale={locale} />;
if (root.firstElementChild) hydrateRoot(root, page);
else createRoot(root).render(page);
