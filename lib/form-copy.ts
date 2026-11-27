import type { Locale } from "./locale";

const ru = {
  fields: { name: "Имя", phone1: "Номер телефона 1", phone2: "Номер телефона 2", portions: "Количество порций", company: "Название компании" },
  required: "Обязательно",
  optional: "Необязательно",
  phoneHint: "9 цифр после +998 — можно вставить номер целиком",
  secondPhoneHint: "Формат: +998 и 9 цифр",
  clearSecondPhone: "Очистить второй номер телефона",
  clear: "Очистить",
  saved: "Заявка сохранена",
  savedDescription: "Данные вашей заявки можно скопировать",
  receiptLabel: "Текст сохранённой заявки",
  receiptFormat: "",
  copy: "Скопировать заявку",
  copied: "Скопировано",
  copiedAnnouncement: "Текст заявки скопирован",
  copyError: "Не удалось скопировать автоматически — выделите текст заявки выше и скопируйте его",
  telegram: "Связаться в Telegram",
  questions: "По вопросам заказа:",
  newOrder: "Новая заявка",
  formLabel: "Заявка на корпоративные обеды",
  website: "Ваш сайт",
  errorSummary: "Проверьте отмеченные поля",
  namePlaceholder: "Например, Азиз",
  decrease: "Уменьшить количество порций",
  increase: "Увеличить количество порций",
  invalidQuantity: "Неверное количество:",
  missingQuantity: "Количество не указано",
  presets: "Быстрый выбор количества порций",
  quantityHint: "Целое число от 1 до 10 000",
  companyPlaceholder: "Название организации",
  total: "Стоимость обедов",
  currency: "сум",
  unitPrice: "45 000 сум за порцию",
  freeDelivery: "Доставка бесплатно",
  paidDelivery: "Доставка оплачивается отдельно",
  freeDeliveryFrom: "Доставка бесплатно от 10 порций",
  call: "Позвонить:",
  saving: "Сохраняем заявку",
  submit: "Отправить заявку",
  footnote: "Номер телефона нужен для связи по заявке, оплата на сайте не требуется",
  noScript: "Для отправки формы включите JavaScript или позвоните",
};

export const formCopy: Record<Locale, typeof ru> = {
  ru,
  uz: {
    fields: { name: "Ismingiz", phone1: "Asosiy telefon raqami", phone2: "Qo‘shimcha telefon raqami", portions: "Porsiyalar soni", company: "Kompaniya nomi" },
    required: "Majburiy",
    optional: "Ixtiyoriy",
    phoneHint: "+998 dan keyin 9 ta raqam — raqamni to‘liq ko‘chirib qo‘yish ham mumkin",
    secondPhoneHint: "Format: +998 va 9 ta raqam",
    clearSecondPhone: "Qo‘shimcha telefon raqamini tozalash",
    clear: "Tozalash",
    saved: "Buyurtmangiz saqlandi",
    savedDescription: "Buyurtma ma’lumotlarini nusxalashingiz mumkin",
    receiptLabel: "Saqlangan buyurtma ma’lumotlari",
    receiptFormat: "Buyurtma nusxasidagi maydon nomlari rus tilida",
    copy: "Buyurtmani nusxalash",
    copied: "Nusxalandi",
    copiedAnnouncement: "Buyurtma ma’lumotlari nusxalandi",
    copyError: "Avtomatik nusxalab bo‘lmadi — yuqoridagi buyurtma matnini belgilang va nusxalang",
    telegram: "Telegram orqali bog‘lanish",
    questions: "Buyurtma bo‘yicha savollar:",
    newOrder: "Yangi buyurtma",
    formLabel: "Kompaniyalar uchun tushlik buyurtmasi",
    website: "Saytingiz",
    errorSummary: "Belgilangan maydonlarni tekshiring",
    namePlaceholder: "Masalan, Aziz",
    decrease: "Porsiyalar sonini kamaytirish",
    increase: "Porsiyalar sonini oshirish",
    invalidQuantity: "Noto‘g‘ri miqdor:",
    missingQuantity: "Porsiyalar soni kiritilmagan",
    presets: "Porsiyalar sonini tez tanlash",
    quantityHint: "1 dan 10 000 gacha butun son",
    companyPlaceholder: "Tashkilot nomi",
    total: "Tushlik narxi",
    currency: "so‘m",
    unitPrice: "Bir porsiya — 45 000 so‘m",
    freeDelivery: "Yetkazib berish bepul",
    paidDelivery: "Yetkazib berish uchun alohida to‘lanadi",
    freeDeliveryFrom: "10 porsiyadan boshlab yetkazib berish bepul",
    call: "Qo‘ng‘iroq qilish:",
    saving: "Buyurtma saqlanmoqda",
    submit: "Buyurtma yuborish",
    footnote: "Telefon raqami buyurtma bo‘yicha bog‘lanish uchun kerak, saytda to‘lov talab qilinmaydi",
    noScript: "Buyurtma yuborish uchun JavaScript’ni yoqing yoki bizga qo‘ng‘iroq qiling",
  },
};

const ruFailures = {
  originMismatch: "Отправьте заявку с этой страницы сайта",
  originInvalid: "Не удалось проверить источник заявки",
  contentType: "Не удалось прочитать заявку — обновите страницу и попробуйте ещё раз",
  bodyTooLarge: "Заявка слишком большая — сократите введённый текст",
  bodyInvalid: "Не удалось прочитать заявку — попробуйте ещё раз",
  fieldsInvalid: "Проверьте поля заявки",
  contactRequired: "Не удалось отправить заявку — свяжитесь с нами по телефону",
  requestIdInvalid: "Обновите страницу и отправьте заявку ещё раз",
  fieldsMarked: "Проверьте отмеченные поля",
  saveFailed: "Не удалось сохранить заявку — попробуйте ещё раз",
  conflict: "Предыдущая заявка уже сохранена — для изменённых данных создайте новую заявку",
  saveUnavailable: "Не удалось сохранить заявку — попробуйте ещё раз или позвоните нам",
  serviceUnavailable: "Сервис временно недоступен — повторите отправку или позвоните нам",
  confirmationMissing: "Не удалось получить подтверждение — повторите отправку этой заявки",
  network: "Нет ответа от сервера — проверьте интернет и попробуйте ещё раз, все поля остаются заполненными",
  rateLimited: "Слишком много попыток — немного подождите и попробуйте ещё раз",
  deliveryPending: "Заявка сохранена, ждём подтверждения доставки — повторите отправку чуть позже",
  deliveryNeedsReview: "Заявка сохранена, доставка пока не подтверждена — свяжитесь с нами по телефону",
};

export type IntakeErrorCode = keyof typeof ruFailures;
export const intakeMessages: Record<Locale, Record<IntakeErrorCode, string>> = {
  ru: ruFailures,
  uz: {
    originMismatch: "Buyurtmani saytning shu sahifasidan yuboring",
    originInvalid: "Buyurtma yuborilgan manbani tekshirib bo‘lmadi",
    contentType: "Buyurtmani o‘qib bo‘lmadi — sahifani yangilang va qayta urinib ko‘ring",
    bodyTooLarge: "Buyurtma hajmi juda katta — kiritilgan matnni qisqartiring",
    bodyInvalid: "Buyurtmani o‘qib bo‘lmadi — qayta urinib ko‘ring",
    fieldsInvalid: "Buyurtma maydonlarini tekshiring",
    contactRequired: "Buyurtmani yuborib bo‘lmadi — bizga qo‘ng‘iroq qiling",
    requestIdInvalid: "Sahifani yangilang va buyurtmani qayta yuboring",
    fieldsMarked: "Belgilangan maydonlarni tekshiring",
    saveFailed: "Buyurtmani saqlab bo‘lmadi — qayta urinib ko‘ring",
    conflict: "Oldingi buyurtma saqlangan — o‘zgartirilgan ma’lumotlar uchun yangi buyurtma yarating",
    saveUnavailable: "Buyurtmani saqlab bo‘lmadi — qayta urinib ko‘ring yoki bizga qo‘ng‘iroq qiling",
    serviceUnavailable: "Xizmat vaqtincha ishlamayapti — qayta yuboring yoki bizga qo‘ng‘iroq qiling",
    confirmationMissing: "Tasdiqni olib bo‘lmadi — shu buyurtmani qayta yuboring",
    network: "Serverdan javob kelmadi — internet aloqasini tekshiring va qayta urinib ko‘ring, kiritilgan ma’lumotlar formada saqlanib turibdi",
    rateLimited: "Urinishlar soni juda ko‘p — biroz kuting va qayta urinib ko‘ring",
    deliveryPending: "Buyurtma saqlandi, yetkazilganini tasdiqlash kutilmoqda — birozdan keyin qayta urinib ko‘ring",
    deliveryNeedsReview: "Buyurtma saqlandi, yetkazilgani hali tasdiqlanmadi — bizga qo‘ng‘iroq qiling",
  },
};

export function isIntakeErrorCode(value: unknown): value is IntakeErrorCode {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(ruFailures, value);
}

export function portionWord(count: number, locale: Locale): string {
  if (locale === "uz") return "porsiya";
  const lastTwo = count % 100;
  if (lastTwo >= 11 && lastTwo <= 14) return "порций";
  const last = count % 10;
  return last === 1 ? "порция" : last >= 2 && last <= 4 ? "порции" : "порций";
}

export function deliveryThreshold(count: number, locale: Locale): string {
  return locale === "uz"
    ? `Yana ${count} porsiya qo‘shsangiz, yetkazib berish bepul`
    : `Ещё ${count} ${portionWord(count, locale)} — и доставка бесплатно`;
}
