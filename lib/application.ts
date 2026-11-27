import type { Locale } from "./locale";

/** Public, dependency-free form rules shared by the browser and intake API. */
export const PORTION_PRICE = 45_000;
export const MAX_PORTIONS = 10_000;

export type ApplicationField = "name" | "phone1" | "phone2" | "portions" | "company";
export type ApplicationErrors = Partial<Record<ApplicationField, string>>;
export type ApplicationErrorCode = "nameRequired" | "nameTooLong" | "nameDigits" | "nameCharacters" | "phone1Invalid" | "phone2Invalid" | "companyText" | "companyTooLong" | "portionsRequired" | "portionsInteger" | "portionsMinimum" | "portionsMaximum";
export type ApplicationErrorCodes = Partial<Record<ApplicationField, ApplicationErrorCode>>;

const APPLICATION_MESSAGES: Record<Locale, Record<ApplicationErrorCode, string>> = {
  ru: {
    nameRequired: "Укажите, как к вам обращаться",
    nameTooLong: "Имя должно быть не длиннее 100 символов",
    nameDigits: "В имени не должно быть цифр",
    nameCharacters: "Введите имя буквами — допустимы пробел, дефис и апостроф",
    phone1Invalid: "Введите номер полностью: +998 и ещё 9 цифр",
    phone2Invalid: "Введите второй номер полностью или оставьте поле пустым",
    companyText: "Введите название компании текстом",
    companyTooLong: "Название компании должно быть не длиннее 160 символов",
    portionsRequired: "Укажите количество порций",
    portionsInteger: "Введите целое число: без букв, дробей и других знаков",
    portionsMinimum: "Минимум — 1 порция",
    portionsMaximum: "Для заявки свыше 10 000 порций свяжитесь с нами по телефону",
  },
  uz: {
    nameRequired: "Ismingizni kiriting",
    nameTooLong: "Ism 100 ta belgidan oshmasligi kerak",
    nameDigits: "Ismda raqam bo‘lmasligi kerak",
    nameCharacters: "Ismni harflar bilan kiriting — bo‘sh joy, chiziqcha va tutuq belgisi ham mumkin",
    phone1Invalid: "Raqamni to‘liq kiriting: +998 va undan keyin 9 ta raqam",
    phone2Invalid: "Qo‘shimcha raqamni to‘liq kiriting yoki maydonni bo‘sh qoldiring",
    companyText: "Kompaniya nomini matn shaklida kiriting",
    companyTooLong: "Kompaniya nomi 160 ta belgidan oshmasligi kerak",
    portionsRequired: "Porsiyalar sonini kiriting",
    portionsInteger: "Butun son kiriting — harf, kasr va boshqa belgilarsiz",
    portionsMinimum: "Kamida 1 porsiya kiriting",
    portionsMaximum: "10 000 porsiyadan ko‘p buyurtma uchun bizga qo‘ng‘iroq qiling",
  },
};

/** Stable codes are retained in UI state so existing errors follow language changes. */
export function localizeApplicationErrors(codes: ApplicationErrorCodes, locale: Locale): ApplicationErrors {
  const errors: ApplicationErrors = {};
  for (const field of Object.keys(codes) as ApplicationField[]) {
    const code = codes[field];
    if (code && Object.prototype.hasOwnProperty.call(APPLICATION_MESSAGES[locale], code)) errors[field] = APPLICATION_MESSAGES[locale][code];
  }
  return errors;
}

export function isApplicationErrorCode(value: unknown): value is ApplicationErrorCode {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(APPLICATION_MESSAGES.ru, value);
}
/** An absent server message must never erase a current client validation error. */
export function mergeApplicationErrors(clientErrors: ApplicationErrors, serverErrors: ApplicationErrors): ApplicationErrors {
  const merged = { ...clientErrors };
  const fields: ApplicationField[] = ["name", "phone1", "phone2", "portions", "company"];
  for (const field of fields) {
    const message = serverErrors[field];
    if (typeof message === "string" && message.trim()) merged[field] = message;
  }
  return merged;
}

export type ApplicationData = {
  name: string;
  phone1: string;
  phone2: string;
  portions: number;
  company: string;
};

/** Accept local nine-digit numbers and the +998/998 international forms. */
export function normalizePhone(value: string): string {
  const input = value.trim();
  if (!input) return "";
  // Do not silently discard letters, another country code, or misplaced plus signs.
  if (!/^\+?[\d\s().-]+$/u.test(input)) return input;
  const digits = input.replace(/\D/g, "");
  if (digits.length === 9 && !input.startsWith("+")) return `+998${digits}`;
  if (digits.length === 12 && digits.startsWith("998")) return `+${digits}`;
  return input;
}

export function displayPhone(value: string): string {
  const phone = normalizePhone(value);
  if (!/^\+998\d{9}$/.test(phone)) return phone;
  const local = phone.slice(4);
  return `+998 ${local.slice(0, 2)} ${local.slice(2, 5)}-${local.slice(5, 7)}-${local.slice(7, 9)}`;
}

/** One-line labels prevent the exported lead from acquiring extra forged fields. */
function singleLine(value: string): string {
  return value
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f]/g, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

export function validateApplication(input: unknown, locale: Locale = "ru"):
  | { ok: true; data: ApplicationData }
  | { ok: false; errors: ApplicationErrors; errorCodes: ApplicationErrorCodes } {
  const record = input && typeof input === "object" && !Array.isArray(input)
    ? input as Record<string, unknown>
    : {};
  const errorCodes: ApplicationErrorCodes = {};
  const name = typeof record.name === "string" ? singleLine(record.name) : "";
  const company = typeof record.company === "string" ? singleLine(record.company) : "";
  const phone1 = typeof record.phone1 === "string" ? normalizePhone(record.phone1) : "";
  const phone2 = typeof record.phone2 === "string" ? normalizePhone(record.phone2) : "";

  if (!name) errorCodes.name = "nameRequired";
  else if (name.length > 100) errorCodes.name = "nameTooLong";
  else if (/\p{N}/u.test(name)) errorCodes.name = "nameDigits";
  else if (!/\p{L}/u.test(name) || !/^[\p{L}\p{M}\s.'’‘ʼʻ`\-‑–]+$/u.test(name)) {
    errorCodes.name = "nameCharacters";
  }

  if (!/^\+998\d{9}$/.test(phone1)) {
    errorCodes.phone1 = "phone1Invalid";
  }
  if (phone2 && !/^\+998\d{9}$/.test(phone2)) {
    errorCodes.phone2 = "phone2Invalid";
  }
  if (record.phone2 != null && typeof record.phone2 !== "string") {
    errorCodes.phone2 = "phone2Invalid";
  }
  if (record.company != null && typeof record.company !== "string") {
    errorCodes.company = "companyText";
  } else if (company.length > 160) {
    errorCodes.company = "companyTooLong";
  }

  const portionsText = typeof record.portions === "string" ? record.portions.trim() : "";
  const portions = typeof record.portions === "number"
    ? record.portions
    : /^\d+$/.test(portionsText) ? Number(portionsText) : NaN;
  if (typeof record.portions === "string" && !portionsText) {
    errorCodes.portions = "portionsRequired";
  } else if (!Number.isSafeInteger(portions)) {
    errorCodes.portions = "portionsInteger";
  } else if (portions < 1) {
    errorCodes.portions = "portionsMinimum";
  } else if (portions > MAX_PORTIONS) {
    errorCodes.portions = "portionsMaximum";
  }

  if (Object.keys(errorCodes).length) return { ok: false, errors: localizeApplicationErrors(errorCodes, locale), errorCodes };
  return { ok: true, data: { name, phone1, phone2, portions, company } };
}

export function formatApplication(data: ApplicationData, date: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tashkent",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return [
    `${part("day")}.${part("month")}.${part("year")}|${part("hour")}:${part("minute")}`,
    `ИМЯ - ${singleLine(data.name)}`,
    `НОМЕР 1 - ${displayPhone(data.phone1)}`,
    `НОМЕР 2 - ${data.phone2 ? displayPhone(data.phone2) : "—"}`,
    `СКОЛЬКО ПОРЦИЙ - ${data.portions}`,
    `Название компании/если есть - ${singleLine(data.company) || "—"}`,
  ].join("\n");
}
