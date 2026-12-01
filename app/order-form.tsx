import { useEffect, useRef, useState, type CSSProperties, type FocusEvent, type FormEvent, type ReactNode } from "react";
import { displayPhone, normalizePhone, validateApplication, mergeApplicationErrors, localizeApplicationErrors, isApplicationErrorCode, MAX_PORTIONS, PORTION_PRICE, type ApplicationErrorCodes, type ApplicationErrors, type ApplicationField } from "../lib/application";
import { formCopy, intakeMessages, isIntakeErrorCode, portionWord, deliveryThreshold, type IntakeErrorCode } from "../lib/form-copy";
import type { Locale } from "../lib/locale";

type Fields = Record<ApplicationField, string>;
type PhoneField = "phone1" | "phone2";
type SavedApplication = { formatted: string };
const API_URL = import.meta.env.VITE_LEADS_API_URL?.trim();
const FIELD_ORDER: ApplicationField[] = ["name", "phone1", "phone2", "portions", "company"];
const INITIAL_FIELDS: Fields = {name: "", phone1: "", phone2: "", portions: "10", company: ""};
const MONEY = {
  ru: new Intl.NumberFormat("ru-RU", {maximumFractionDigits: 0}),
  uz: new Intl.NumberFormat("uz-Latn-UZ", {maximumFractionDigits: 0}),
};
/** Use the same readable thousands grouping as the offer in both languages. */
function moneyForLocale(locale: Locale) {
  return {format: (value: number) => MONEY[locale].formatToParts(value).map(part => part.type === "group" ? "\u00a0" : part.value).join("")};
}
const isCanonicalPhone = (value: string) => /^\+998\d{9}$/.test(value);

class SubmissionError extends Error {
  code: IntakeErrorCode;
  constructor(code: IntakeErrorCode) { super(code); this.code = code; }
}

function trackLead(eventID: string) {
  try {
    const fbq = (window as Window & { fbq?: (...args: unknown[]) => void }).fbq;
    fbq?.("track", "Lead", {}, { eventID });
  } catch { /* analytics must never break the form */ }
}

function Icon({name}: {name: "check" | "minus" | "plus" | "copy" | "truck" | "close"}) {
  const paths: Record<typeof name, ReactNode> = {
    check: <path d="m5 12 4 4L19 6" />,
    minus: <path d="M5 12h14" />,
    plus: <path d="M5 12h14M12 5v14" />,
    copy: <><rect x="8" y="8" width="12" height="13" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></>,
    truck: <><path d="M3 5h11v12H3ZM14 9h4l3 4v4h-7" /><circle cx="7" cy="18" r="2" /><circle cx="18" cy="18" r="2" /></>,
    close: <path d="m7 7 10 10M7 17 17 7" />,
  };
  return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

/** Only a fully valid number is normalized; malformed input remains available for correction. */
function phoneDisplayValue(value: string, editing: boolean) {
  const normalized = normalizePhone(value);
  if (!isCanonicalPhone(normalized)) return value;
  return editing ? normalized.slice(4) : displayPhone(normalized).slice(5);
}

function extractServerErrorCodes(value: unknown): ApplicationErrorCodes {
  if (!value || typeof value !== "object") return {};
  const errors: ApplicationErrorCodes = {};
  for (const key of FIELD_ORDER) {
    const message = (value as Record<string, unknown>)[key];
    if (isApplicationErrorCode(message)) errors[key] = message;
  }
  return errors;
}

export default function OrderForm({locale}: {locale: Locale}) {
  const copy = formCopy[locale];
  const money = moneyForLocale(locale);
  const [fields, setFields] = useState<Fields>(INITIAL_FIELDS);
  const [touched, setTouched] = useState<Partial<Record<ApplicationField, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [serverErrorCodes, setServerErrorCodes] = useState<ApplicationErrorCodes>({});
  const [editingPhone, setEditingPhone] = useState<PhoneField | null>(null);
  const [interactive, setInteractive] = useState(false);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<IntakeErrorCode | null>(null);
  const [result, setResult] = useState<SavedApplication | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const requestId = useRef("");
  const lastPayload = useRef("");
  const sendingRef = useRef(false);
  const resetFocus = useRef(false);
  const receiptHeading = useRef<HTMLHeadingElement>(null);
  const copyTimeout = useRef<number | undefined>(undefined);

  const validation = validateApplication(fields, locale);
  const serverErrors = localizeApplicationErrors(serverErrorCodes, locale);
  const allErrors = mergeApplicationErrors(validation.ok ? {} : validation.errors, serverErrors);
  const errors: ApplicationErrors = {};
  for (const key of FIELD_ORDER) if (submitted || touched[key] || serverErrors[key]) errors[key] = allErrors[key];
  const invalidFields = FIELD_ORDER.filter(key => Boolean(errors[key]));
  const portions = /^\d+$/.test(fields.portions) ? Number(fields.portions) : NaN;
  const validCount = Number.isSafeInteger(portions) && portions >= 1 && portions <= MAX_PORTIONS;
  const freeDelivery = validCount && portions >= 10;
  const portionsUntilFreeDelivery = validCount && !freeDelivery ? 10 - portions : 0;

  useEffect(() => {
    if (result) receiptHeading.current?.focus();
    else if (resetFocus.current) { document.getElementById("field-name")?.focus(); resetFocus.current = false; }
  }, [result]);
  useEffect(() => setInteractive(true), []);
  useEffect(() => () => { if (copyTimeout.current) window.clearTimeout(copyTimeout.current); }, []);

  function update(key: ApplicationField, value: string) {
    setFields(previous => ({...previous, [key]: value}));
    setServerErrorCodes(previous => {
      if (!(key in previous)) return previous;
      const next = {...previous};
      delete next[key];
      return next;
    });
    setFailure(null);
  }
  function touch(key: ApplicationField) { setTouched(previous => ({...previous, [key]: true})); }
  function focusField(key: ApplicationField) { document.getElementById(`field-${key}`)?.focus(); }
  function setCount(value: number) { update("portions", String(value)); touch("portions"); }
  function stepCount(amount: number) {
    setCount(validCount ? Math.min(MAX_PORTIONS, Math.max(1, portions + amount)) : 1);
  }

  function fieldLabel(key: ApplicationField, optional = false) {
    return <div className="field-label-row"><label htmlFor={`field-${key}`}>{copy.fields[key]}</label><span className={`field-requirement ${optional ? "is-optional" : "is-required"}`} id={`requirement-${key}`}>{optional ? copy.optional : copy.required}</span></div>;
  }
  function errorMessage(key: ApplicationField) {
    return errors[key] ? <p className="field-error" id={`error-${key}`}>{errors[key]}</p> : null;
  }
  function describedBy(key: ApplicationField, hint = false) {
    return [`requirement-${key}`, hint ? `hint-${key}` : "", errors[key] ? `error-${key}` : ""].filter(Boolean).join(" ");
  }

  function phoneFocus(key: PhoneField, event: FocusEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const normalized = normalizePhone(fields[key]);
    const valid = isCanonicalPhone(normalized);
    const raw = input.value;
    const start = input.selectionStart ?? raw.length;
    const end = input.selectionEnd ?? start;
    const startDigits = raw.slice(0, start).replace(/\D/g, "").length;
    const endDigits = raw.slice(0, end).replace(/\D/g, "").length;
    setEditingPhone(key);
    if (valid) requestAnimationFrame(() => {
      if (document.activeElement === input) input.setSelectionRange(startDigits, endDigits);
    });
  }
  function phoneField(key: PhoneField, optional = false) {
    const displayValue = phoneDisplayValue(fields[key], editingPhone === key);
    const explicitCode = displayValue.trim().startsWith("+");
    return <div className={`form-field field-${key} ${errors[key] ? "has-error" : ""}`}>
      {fieldLabel(key, optional)}
      <div className={`phone-input-wrap ${errors[key] ? "has-error" : ""} ${explicitCode ? "is-foreign" : ""}`}>
        {!explicitCode && <span className="phone-prefix" aria-hidden="true">+998</span>}
        <input id={`field-${key}`} name={key} type="tel" inputMode="tel" autoComplete={key === "phone1" ? "tel-national" : "off"} value={displayValue}
          placeholder="99 000 00 00" required={!optional} disabled={sending} maxLength={32}
          aria-invalid={Boolean(errors[key])} aria-describedby={describedBy(key, true)}
          onFocus={event => phoneFocus(key, event)} onBlur={() => {setEditingPhone(null); touch(key);}}
          onChange={event => {
            const raw = event.target.value;
            const normalized = normalizePhone(raw);
            update(key, isCanonicalPhone(normalized) ? normalized.slice(4) : raw);
            if (/[^\d\s().+\-]/u.test(raw) || (raw.trim().startsWith("+") && !raw.trim().startsWith("+998"))) touch(key);
          }} />
      </div>
      <div className="phone-help-row">
        <p className="field-hint" id={`hint-${key}`}>{optional ? copy.secondPhoneHint : copy.phoneHint}</p>
        {optional && fields[key] && <button className="phone-clear" type="button" aria-label={copy.clearSecondPhone} disabled={sending} onClick={() => {update(key, ""); touch(key); focusField(key);}}><Icon name="close" /><span>{copy.clear}</span></button>}
      </div>
      {errorMessage(key)}
    </div>;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sendingRef.current) return;
    setSubmitted(true); setFailure(null); setServerErrorCodes({});
    const checked = validateApplication(fields, locale);
    if (!checked.ok) {
      const first = FIELD_ORDER.find(key => checked.errors[key]);
      if (first) requestAnimationFrame(() => focusField(first));
      return;
    }
    if (!API_URL || typeof crypto.randomUUID !== "function") {
      setFailure("serviceUnavailable");
      return;
    }
    const payload = JSON.stringify(checked.data);
    if (!requestId.current || payload !== lastPayload.current) {
      requestId.current = crypto.randomUUID(); lastPayload.current = payload;
    }
    const website = String(new FormData(event.currentTarget).get("website") ?? "");
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 20000);
    sendingRef.current = true; setSending(true);
    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...checked.data, clientRequestId: requestId.current, locale, website }),
        credentials: "omit",
        redirect: "error",
        signal: controller.signal,
      });
      const raw: unknown = await response.json().catch(() => null);
      if (!raw || typeof raw !== "object") throw new SubmissionError(response.status === 429 ? "rateLimited" : "serviceUnavailable");
      const data = raw as Record<string, unknown>;
      if (!response.ok || data.ok !== true) {
        const receivedErrors = extractServerErrorCodes(data.errorCodes);
        setServerErrorCodes(receivedErrors);
        const first = FIELD_ORDER.find(key => receivedErrors[key]);
        if (first) requestAnimationFrame(() => focusField(first));
        throw new SubmissionError(isIntakeErrorCode(data.errorCode) ? data.errorCode : response.status === 429 ? "rateLimited" : "saveFailed");
      }
      if (data.delivery !== "delivered" || typeof data.id !== "string" || typeof data.formatted !== "string") {
        throw new SubmissionError("confirmationMissing");
      }
      setResult({ formatted: data.formatted });
      trackLead(data.id);
    } catch (error) {
      setFailure(error instanceof SubmissionError ? error.code : "network");
    } finally {
      window.clearTimeout(timeout); sendingRef.current = false; setSending(false);
    }
  }

  function reset() {
    if (copyTimeout.current) { window.clearTimeout(copyTimeout.current); copyTimeout.current = undefined; }
    resetFocus.current = true;
    setFields(INITIAL_FIELDS); setTouched({}); setSubmitted(false); setServerErrorCodes({}); setFailure(null); setResult(null); setCopied(false); setCopyError(false); setEditingPhone(null);
    requestId.current = ""; lastPayload.current = "";
  }

  return <div className={`order-ticket ${result ? "is-complete" : ""}`}>
    {result ? <div className="receipt-success receipt-enter">
      <span className="success-icon"><Icon name="check" /></span><h3 ref={receiptHeading} tabIndex={-1}>{copy.saved}</h3>
      <p>{copy.savedDescription}</p>
      {copy.receiptFormat && <p className="field-hint">{copy.receiptFormat}</p>}
      <pre className="receipt-data" tabIndex={0} aria-label={copy.receiptLabel}><span lang="ru">{result.formatted}</span></pre>
      <div className="receipt-actions"><button className="button button-red" type="button" onClick={async () => {
        try {
          await navigator.clipboard.writeText(result.formatted); setCopied(true); setCopyError(false);
          if (copyTimeout.current) window.clearTimeout(copyTimeout.current);
          copyTimeout.current = window.setTimeout(() => setCopied(false), 2500);
        } catch { setCopyError(true); }
      }}><Icon name={copied ? "check" : "copy"} />{copied ? copy.copied : copy.copy}</button><a className="button button-outline" href="https://t.me/TAYYOR_OBED2" target="_blank" rel="noreferrer">{copy.telegram}</a></div>
      <p className="receipt-note">{copy.questions} <a href="tel:+998991300220">99 130-02-20</a></p>
      <p className="sr-only" role="status">{copied ? copy.copiedAnnouncement : ""}</p>
      {copyError && <p className="field-error" role="status">{copy.copyError}</p>}
      <button className="text-button new-order" type="button" onClick={reset}>{copy.newOrder}</button>
    </div> : <>
      <form method="post" inert={!interactive} noValidate onSubmit={submit} aria-label={copy.formLabel} aria-busy={sending}>
        <div className="honeypot" aria-hidden="true"><label htmlFor="website">{copy.website}</label><input id="website" name="website" tabIndex={-1} autoComplete="off" /></div>
        {submitted && invalidFields.length > 0 && <div className="form-error-summary" role="alert"><strong>{copy.errorSummary}</strong><ul>{invalidFields.map(key => <li key={key}><button type="button" onClick={() => focusField(key)}>{copy.fields[key]}: {errors[key]}</button></li>)}</ul></div>}
        <div className={`form-field field-name ${errors.name ? "has-error" : ""}`}>{fieldLabel("name")}
          <input id="field-name" name="name" type="text" autoComplete="name" value={fields.name} placeholder={copy.namePlaceholder} required disabled={sending} maxLength={100} aria-invalid={Boolean(errors.name)} aria-describedby={describedBy("name")}
            onChange={event => {update("name", event.target.value); if (/\p{N}/u.test(event.target.value)) touch("name");}} onBlur={() => touch("name")} />{errorMessage("name")}
        </div>
        <div className="phone-fields">{phoneField("phone1")}{phoneField("phone2", true)}</div>
        <div className={`form-field portion-field ${errors.portions ? "has-error" : ""}`}>{fieldLabel("portions")}
          <div className="portions-row"><div className={`stepper ${errors.portions ? "has-error" : ""}`}>
            <button type="button" onClick={() => stepCount(-1)} disabled={sending || (validCount && portions <= 1)} aria-label={copy.decrease}><Icon name="minus" /></button>
            <input id="field-portions" name="portions" type="text" role="spinbutton" inputMode="numeric" pattern="[0-9]+" value={fields.portions} required disabled={sending} maxLength={20}
              aria-valuemin={1} aria-valuemax={MAX_PORTIONS} aria-valuenow={validCount ? portions : undefined}
              aria-valuetext={validCount ? `${money.format(portions)} ${portionWord(portions, locale)}` : fields.portions ? `${copy.invalidQuantity} ${fields.portions}` : copy.missingQuantity}
              aria-invalid={Boolean(errors.portions)} aria-describedby={describedBy("portions", true)}
              onChange={event => {const raw = event.target.value; update("portions", raw); if (raw && (!/^\d+$/.test(raw) || Number(raw) < 1 || Number(raw) > MAX_PORTIONS)) touch("portions");}}
              onBlur={() => {touch("portions"); if (validCount) update("portions", String(portions));}}
              onKeyDown={event => {if (event.key === "ArrowUp" || event.key === "ArrowDown") {event.preventDefault(); stepCount(event.key === "ArrowUp" ? 1 : -1);}}} />
            <button type="button" onClick={() => stepCount(1)} disabled={sending || (validCount && portions >= MAX_PORTIONS)} aria-label={copy.increase}><Icon name="plus" /></button>
          </div><div className="quantity-presets" aria-label={copy.presets}>{[10, 20, 50].map(count => <button key={count} type="button" disabled={sending} aria-label={`${count} ${portionWord(count, locale)}`} aria-pressed={validCount && portions === count} onClick={() => setCount(count)}>{count}</button>)}</div></div>
          <p className="field-hint quantity-hint" id="hint-portions">{copy.quantityHint}</p>{errorMessage("portions")}
        </div>
        <div className={`form-field field-company ${errors.company ? "has-error" : ""}`}>{fieldLabel("company", true)}
          <input id="field-company" name="company" type="text" autoComplete="organization" value={fields.company} placeholder={copy.companyPlaceholder} disabled={sending} maxLength={160} aria-invalid={Boolean(errors.company)} aria-describedby={describedBy("company")}
            onChange={event => update("company", event.target.value)} onBlur={() => touch("company")} />{errorMessage("company")}
        </div>
        <div className="order-summary" aria-live="polite" aria-atomic="true"><div className="summary-row"><span>{copy.total}</span><strong><span className="total-value" key={validCount ? portions : "invalid"}>{validCount ? money.format(portions * PORTION_PRICE) : "—"}{validCount && <small> {copy.currency}</small>}</span></strong></div><span className="unit-price">{validCount ? `${money.format(portions)} × 45 000 ${copy.currency}` : copy.unitPrice}</span>
          <div className={`delivery-note ${freeDelivery ? "is-free" : ""}`}><Icon name={freeDelivery ? "check" : "truck"} /><span>{freeDelivery ? copy.freeDelivery : validCount ? copy.paidDelivery : copy.freeDeliveryFrom}</span></div>
          {validCount && <div className={`delivery-progress ${freeDelivery ? "is-complete" : ""}`} aria-hidden="true">{Array.from({length: 10}, (_, index) => <span key={index} className={index < portions ? "is-filled" : ""} style={{"--segment-index": index} as CSSProperties} />)}</div>}
          {portionsUntilFreeDelivery > 0 && <p className="delivery-threshold">{deliveryThreshold(portionsUntilFreeDelivery, locale)}</p>}
        </div>
        {failure && <div className="submit-error" role="alert">{intakeMessages[locale][failure]}<a href="tel:+998991300220">{copy.call} 99 130-02-20</a></div>}
        {/* In WebKit, a blur error can move the button between pointerdown and click. */}
        <button className="button button-red submit-button" type="submit" disabled={!interactive || sending}
          onPointerDown={event => { if (event.isPrimary && event.button === 0) event.preventDefault(); }}>{sending ? <><span className="spinner" />{copy.saving}</> : copy.submit}</button>
        <p className="form-footnote submit-note">{copy.footnote}</p>
      </form>
      <noscript><p>{copy.noScript} <a href="tel:+998991300220">99 130-02-20</a></p></noscript>
    </>}
  </div>;
}
