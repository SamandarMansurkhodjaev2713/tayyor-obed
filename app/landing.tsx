"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import OrderForm from "./order-form";
import { landingCopy } from "../lib/landing-copy";
import { localeFromPath, localePath, siteUrl, type Locale } from "../lib/locale";

type IconName = "phone" | "telegram" | "check" | "truck";
function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, ReactNode> = {
    phone: <path d="m8 3 3 5-2.5 2a14 14 0 0 0 5.5 5.5l2-2.5 5 3c.5 4-2 5.5-5 4.5A20 20 0 0 1 3.5 8C2.5 5 4 2.5 8 3Z" />,
    telegram: <><path d="m21 3-4 18-6-6-4 3 1-7L21 3 3 9l5 2" /><path d="m8 11 9-5-6 9" /></>,
    check: <path className="check-stroke" d="m5 12 4 4L19 6" />,
    truck: <><path d="M3 5h11v12H3ZM14 9h4l3 4v4h-7" /><circle cx="7" cy="18" r="2" /><circle cx="18" cy="18" r="2" /></>,
  };
  return <svg className={`icon icon-${name}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

const photos = [
  { src: `${import.meta.env.BASE_URL}images/fresh-lunch-in-hand.webp`, width: 1244, height: 1600 },
  { src: `${import.meta.env.BASE_URL}images/branded-delivery-bag.webp`, width: 1231, height: 1600 },
];

function MealGallery({locale}: {locale: Locale}) {
  const copy = landingCopy[locale].gallery;
  const [selected, setSelected] = useState(0);
  return <figure className="meal-gallery">
    <div className="gallery-card">
      <div className="gallery-stage">
        <div className="gallery-photos">
        {photos.map((photo, index) => <img key={photo.src} className={`gallery-photo ${selected === index ? "is-current" : ""}`} src={photo.src} alt={selected === index ? copy.photos[index].alt : ""} aria-hidden={selected !== index} width={photo.width} height={photo.height} fetchPriority={index === 0 ? "high" : "auto"} loading={index === 0 ? "eager" : "lazy"} />)}
        </div>
      </div>
      <div className="gallery-controls" role="group" aria-label={copy.aria} style={{ "--selected-photo": selected } as CSSProperties}>
        <span className="gallery-control-highlight" aria-hidden="true" />
        {photos.map((photo, index) => <button key={photo.src} type="button" aria-pressed={selected === index} onClick={() => setSelected(index)}><img src={photo.src} width="36" height="36" alt="" /><span>{copy.photos[index].label}</span></button>)}
      </div>
    </div>
    <figcaption aria-live="polite">{copy.photos[selected].caption}</figcaption>
  </figure>;
}

const ingredientEmojis = ["🍛", "🥗", "🍞", "🥤"];

export default function Landing({initialLocale}: {initialLocale: Locale}) {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [languageAnnouncement, setLanguageAnnouncement] = useState("");
  const t = landingCopy[locale];
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [showDock, setShowDock] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const primaryActionRef = useRef<HTMLAnchorElement>(null);
  const formRef = useRef<HTMLElement>(null);
  const navigationFrame = useRef<number | null>(null);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = t.meta.title;
    const canonical = siteUrl(locale, window.location.origin)!;
    const metadata: Record<string, string> = {
      'meta[name="description"]': t.meta.description,
      'meta[property="og:title"]': t.meta.title,
      'meta[property="og:description"]': t.meta.description,
      'meta[property="og:locale"]': t.meta.ogLocale,
      'meta[property="og:locale:alternate"]': landingCopy[locale === "ru" ? "uz" : "ru"].meta.ogLocale,
      'meta[property="og:url"]': canonical,
      'meta[property="og:image:alt"]': t.meta.imageAlt,
      'meta[name="twitter:title"]': t.meta.title,
      'meta[name="twitter:description"]': t.meta.description,
      'meta[name="twitter:image:alt"]': t.meta.imageAlt,
    };
    for (const [selector, content] of Object.entries(metadata)) {
      document.querySelector<HTMLMetaElement>(selector)?.setAttribute("content", content);
    }
    document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.setAttribute("href", canonical);
  }, [locale, t]);

  useEffect(() => {
    const restoreLanguage = () => {
      const restored = localeFromPath(window.location.pathname);
      if (restored) setLocale(restored);
    };
    window.addEventListener("popstate", restoreLanguage);
    return () => window.removeEventListener("popstate", restoreLanguage);
  }, []);

  function changeLanguage(next: Locale) {
    if (next === locale) return;
    const url = new URL(window.location.href);
    url.pathname = localePath(next);
    // Replace only the locale URL, keeping the mounted form, focus and section.
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    setLocale(next);
    setLanguageAnnouncement(landingCopy[next].languageChanged);
  }

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add("in-view");
        observer.unobserve(entry.target);
      }
    }), { threshold: 0.08 });
    if (!reducedMotion) document.querySelectorAll("[data-reveal]").forEach(element => {
      element.classList.add("will-reveal");
      observer.observe(element);
    });

    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        setScrolled(window.scrollY > 12);
        const headerBottom = headerRef.current?.getBoundingClientRect().bottom ?? 0;
        const actionBottom = primaryActionRef.current?.getBoundingClientRect().bottom ?? Infinity;
        const formTop = formRef.current?.getBoundingClientRect().top ?? 0;
        setShowDock(actionBottom <= headerBottom && formTop >= window.innerHeight);
        frame = 0;
      });
    };
    const onResize = () => { if (window.innerWidth > 960) setMenuOpen(false); onScroll(); };
    const layoutObserver = new ResizeObserver(onScroll);
    if (primaryActionRef.current) layoutObserver.observe(primaryActionRef.current.closest("section")!);
    const lunchSection = document.getElementById("lunch");
    if (lunchSection) layoutObserver.observe(lunchSection);
    if (formRef.current) layoutObserver.observe(formRef.current);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      observer.disconnect();
      layoutObserver.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(frame);
      if (navigationFrame.current) cancelAnimationFrame(navigationFrame.current);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setMenuOpen(false); menuButtonRef.current?.focus(); }
    };
    const onOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !headerRef.current?.contains(event.target)) setMenuOpen(false);
    };
    document.addEventListener("keydown", onEscape);
    document.addEventListener("pointerdown", onOutside);
    return () => {
      document.removeEventListener("keydown", onEscape);
      document.removeEventListener("pointerdown", onOutside);
    };
  }, [menuOpen]);

  function selectSection(id: string) {
    setMenuOpen(false);
    if (navigationFrame.current) cancelAnimationFrame(navigationFrame.current);
    navigationFrame.current = requestAnimationFrame(() => {
      const heading = document.getElementById(id === "order" ? "order-title" : `${id}-heading`);
      heading?.closest("[data-reveal]")?.classList.add("in-view");
      heading?.focus({ preventScroll: true });
      navigationFrame.current = null;
    });
  }

  return <>
    <a className="skip-link" href="#content">{t.skip}</a>
    <header ref={headerRef} className={`site-header ${scrolled ? "is-scrolled" : ""} ${menuOpen ? "menu-is-open" : ""}`} onBlur={event => { if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false); }}>
      <div className="nav-shell">
        <a className="brand" href="#content" aria-label={t.home} onClick={() => setMenuOpen(false)}><img src={`${import.meta.env.BASE_URL}images/logo-red.png`} alt="Tayyor Obed" width="112" height="52" /></a>
        <nav className="desktop-nav" aria-label={t.navigation}>
          <a href="#lunch" onClick={() => selectSection("lunch")}>{t.composition}</a>
          <a href="#delivery" onClick={() => selectSection("delivery")}>{t.delivery}</a>
        </nav>
        <div className="nav-actions">
          <a href="tel:+998991300220" className="nav-phone" aria-label={`${t.call}: +998 99 130-02-20`}><Icon name="phone" /><span>99 130-02-20</span></a>
          <nav className="language-switch" aria-label={t.language}>
            {(["ru", "uz"] as const).map(language => <a key={language} href={localePath(language)} hrefLang={language} lang={language} aria-label={language === "ru" ? "Русский" : "O‘zbekcha"} aria-current={locale === language ? "page" : undefined} onClick={event => {
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault(); changeLanguage(language);
            }}>{language.toUpperCase()}</a>)}
          </nav>
          <a href="#order" className="button button-red nav-cta" onClick={() => selectSection("order")}>{t.cta}</a>
          <button ref={menuButtonRef} className="menu-toggle" type="button" aria-label={menuOpen ? t.closeMenu : t.openMenu} aria-expanded={menuOpen} aria-controls="mobile-navigation" onClick={() => setMenuOpen(open => !open)}><span className="menu-lines" aria-hidden="true"><i /><i /><i /></span></button>
        </div>
      </div>
      <nav id="mobile-navigation" className={`mobile-navigation ${menuOpen ? "is-open" : ""}`} aria-label={t.mobileNavigation} inert={!menuOpen} aria-hidden={!menuOpen}>
        <div className="mobile-navigation-inner">
          <a href="#lunch" onClick={() => selectSection("lunch")}>{t.composition}</a>
          <a href="#delivery" onClick={() => selectSection("delivery")}>{t.delivery}</a>
          <a href="#order" onClick={() => selectSection("order")}>{t.cta}</a>
          <div className="mobile-menu-contacts"><a className="mobile-menu-phone" href="tel:+998991300220"><Icon name="phone" />99 130-02-20</a><a href="https://t.me/TAYYOR_OBED2" target="_blank" rel="noreferrer"><Icon name="telegram" />Telegram</a><a href="https://t.me/Tayyor_obedbot" target="_blank" rel="noreferrer">{t.bot}</a></div>
        </div>
      </nav>
    </header>

    <main id="content">
      <section className="hero section-shell" aria-labelledby="hero-heading">
        <div className="hero-copy">
          <h1 id="hero-heading">{t.headline.map((line, index) => <span key={index} className={`headline-line ${index === 1 ? "headline-accent" : ""}`}>{line}{index < 2 ? " " : ""}</span>)}</h1>
          <p className="hero-description">{t.description}</p>
          <div className="hero-offer">
            <div className="hero-price"><strong>45 000</strong><span>{t.currency}<br />{t.perPortion}</span></div>
            <span className="halal-badge"><Icon name="check" />{t.halal}</span>
          </div>
          <div className="hero-actions"><a ref={primaryActionRef} className="button button-red" href="#order" onClick={() => selectSection("order")}>{t.cta}</a><a className="quiet-link" href="#lunch" onClick={() => selectSection("lunch")}>{t.composition}</a></div>
          <p className="hero-delivery"><Icon name="truck" /><strong>{t.freeDelivery}</strong></p>
        </div>
        <MealGallery locale={locale} />
      </section>

      <section id="lunch" className="lunch-section" aria-labelledby="lunch-heading">
        <div className="section-shell meal-details">
          <div className="meal-composition" data-reveal>
            <div className="section-heading"><h2 id="lunch-heading" tabIndex={-1}>{t.composition}</h2><p>{t.included}</p></div>
            <div className="ingredients">{ingredientEmojis.map((emoji, index) => <div className="ingredient" key={emoji} style={{ "--ingredient-index": index } as CSSProperties}><div className="ingredient-plate"><span className="ingredient-emoji" aria-hidden="true">{emoji}</span></div><h3>{t.ingredients[index]}</h3></div>)}</div>
            <div className="meal-total"><span>{t.setPrice}</span><strong>45 000 <small>{t.currency}</small></strong></div>
          </div>
          <div id="delivery" className="delivery-details" data-reveal>
            <div className="delivery-heading"><Icon name="truck" /><h2 id="delivery-heading" tabIndex={-1}>{t.delivery}</h2></div>
            <p className="delivery-main"><strong>{t.free}</strong><span>{t.deliveryBeforeCount}<b>10</b>{t.deliveryAfterCount}</span></p>
            <p className="delivery-clarification">{t.deliveryClarification}</p>
          </div>
        </div>
      </section>

      <section id="order" className="order-section" ref={formRef} aria-labelledby="order-title">
        <div className="order-layout section-shell">
          <div className="order-intro">
            <h2 id="order-title" tabIndex={-1}>{t.orderTitle[0]}<br /><span className="headline-accent">{t.orderTitle[1]}</span></h2>
            <p>{t.orderIntro}</p>
            <div className="order-reference"><span>{t.onePortion}</span><strong>45 000 <small>{t.currency}</small></strong></div>
            <div className="order-support"><span>{t.orderQuestions}</span><a href="tel:+998991300220"><Icon name="phone" />99 130-02-20</a><a href="https://t.me/TAYYOR_OBED2" target="_blank" rel="noreferrer"><Icon name="telegram" />@TAYYOR_OBED2</a></div>
          </div>
          <div className="ticket-holder"><OrderForm locale={locale} /></div>
        </div>
      </section>
    </main>

    <footer className="site-footer">
      <div className="section-shell footer-inner">
        <div className="footer-top">
          <a className="footer-brand" href="#content" aria-label={t.home}><img src={`${import.meta.env.BASE_URL}images/logo-white.png`} alt="Tayyor Obed" width="230" height="107" /></a>
          <div className="footer-contact-links">
            <a href="tel:+998991300220" className="footer-phone"><span>{t.phone}</span><strong>99 130-02-20</strong></a>
            <a href="https://t.me/TAYYOR_OBED2" target="_blank" rel="noreferrer"><span>Telegram</span><strong>@TAYYOR_OBED2</strong></a>
            <a href="https://t.me/Tayyor_obedbot" target="_blank" rel="noreferrer"><span>{t.bot}</span><strong>@Tayyor_obedbot</strong></a>
          </div>
        </div>
        <div className="footer-bottom"><span suppressHydrationWarning>© {new Date().getFullYear()} Tayyor Obed</span><span>{t.footer}</span></div>
      </div>
    </footer>
    <div className={`mobile-order-dock ${showDock && !menuOpen ? "is-visible" : ""}`} inert={!showDock || menuOpen} aria-hidden={!showDock || menuOpen}><div><strong>45 000 <small>{t.currency}</small></strong><span>{t.perPortion}</span></div><a className="button button-red" href="#order" aria-label={t.cta} onClick={() => selectSection("order")}>{t.dockCta}</a></div>
    <span className="sr-only" role="status" aria-live="polite" lang={locale}>{languageAnnouncement}</span>
  </>;
}
