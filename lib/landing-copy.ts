import type { Locale } from "./locale";

type LandingCopy = {
  meta: { title: string; description: string; imageAlt: string; ogLocale: string };
  skip: string; home: string; navigation: string; mobileNavigation: string;
  openMenu: string; closeMenu: string; language: string; call: string;
  composition: string; delivery: string; cta: string; dockCta: string; bot: string;
  headline: readonly [string, string, string]; description: string;
  currency: string; perPortion: string; halal: string; freeDelivery: string;
  gallery: { aria: string; photos: readonly [{alt: string; label: string; caption: string}, {alt: string; label: string; caption: string}] };
  ingredients: readonly [string, string, string, string]; included: string; setPrice: string;
  free: string; deliveryBeforeCount: string; deliveryAfterCount: string; deliveryClarification: string;
  orderTitle: readonly [string, string]; orderIntro: string; onePortion: string; orderQuestions: string;
  phone: string; footer: string; languageChanged: string;
};

export const landingCopy: Record<Locale, LandingCopy> = {
  ru: {
    meta: {
      title: "Tayyor Obed — домашние обеды для компаний",
      description: "Комплексный домашний обед за 45 000 сум: горячее, салат, хлеб и компот, всё ХАЛЯЛЬ, бесплатная доставка от 10 порций — оставьте заявку для вашей команды",
      imageAlt: "Домашний обед Tayyor Obed",
      ogLocale: "ru_RU",
    },
    skip: "Перейти к содержимому", home: "Tayyor Obed — начало страницы",
    navigation: "Разделы сайта", mobileNavigation: "Мобильное меню",
    openMenu: "Открыть меню", closeMenu: "Закрыть меню", language: "Язык сайта", call: "Позвонить",
    composition: "Состав обеда", delivery: "Доставка", cta: "Оставить заявку", dockCta: "Оставить заявку", bot: "Telegram-бот",
    headline: ["Комплексный", "домашний обед", "для компаний"],
    description: "Горячее, салат, хлеб и компот",
    currency: "сум", perPortion: "за порцию", halal: "Всё ХАЛЯЛЬ",
    freeDelivery: "От 10 порций — доставка бесплатно",
    gallery: {
      aria: "Фотографии обеда и упаковки",
      photos: [
        {alt: "Пример подачи обеда Tayyor Obed", label: "Подача", caption: "Пример подачи — меню уточняйте при заказе"},
        {alt: "Фирменная упаковка Tayyor Obed", label: "Упаковка", caption: "Фирменная упаковка Tayyor Obed"},
      ],
    },
    ingredients: ["Горячее", "Салат", "Хлеб", "Компот"], included: "Всё входит в стоимость порции", setPrice: "За весь комплект",
    free: "Бесплатно", deliveryBeforeCount: "от ", deliveryAfterCount: " порций",
    deliveryClarification: "Стоимость платной доставки уточним при согласовании заявки",
    orderTitle: ["Заявка на", "обеды"],
    orderIntro: "Укажите контакты и количество порций — стоимость обедов рассчитается в форме",
    onePortion: "Одна порция", orderQuestions: "Вопросы по заказу", phone: "Телефон", footer: "Корпоративные обеды",
    languageChanged: "Выбран русский язык",
  },
  uz: {
    meta: {
      title: "Tayyor Obed — kompaniyalar uchun tushlik",
      description: "Uy taomlaridan tushlik to‘plami — 45 000 so‘m: issiq taom, salat, non va kompot, barchasi HALOL, 10 porsiyadan boshlab yetkazib berish bepul",
      imageAlt: "Tayyor Obed tushlik to‘plami",
      ogLocale: "uz_UZ",
    },
    skip: "Asosiy mazmunga o‘tish", home: "Tayyor Obed — sahifa boshiga",
    navigation: "Sayt bo‘limlari", mobileNavigation: "Mobil menyu",
    openMenu: "Menyuni ochish", closeMenu: "Menyuni yopish", language: "Sayt tili", call: "Qo‘ng‘iroq qilish",
    composition: "Tushlik tarkibi", delivery: "Yetkazib berish", cta: "Buyurtma qoldirish", dockCta: "Buyurtma", bot: "Telegram boti",
    headline: ["Kompaniyalar uchun", "uy taomlaridan", "tushlik to‘plami"],
    description: "Issiq taom, salat, non va kompot",
    currency: "so‘m", perPortion: "1 porsiya uchun", halal: "Barchasi HALOL",
    freeDelivery: "10 porsiyadan boshlab — yetkazib berish bepul",
    gallery: {
      aria: "Tushlik va qadoq suratlari",
      photos: [
        {alt: "Tayyor Obed tushlik namunasi", label: "Tushlik", caption: "Tushlik namunasi — menyuni buyurtma berishda aniqlashtiring"},
        {alt: "Tayyor Obed firmali qadog‘i", label: "Qadoq", caption: "Tayyor Obed qadog‘i"},
      ],
    },
    ingredients: ["Issiq taom", "Salat", "Non", "Kompot"], included: "Hammasi porsiya narxiga kiradi", setPrice: "To‘plam narxi",
    free: "Bepul", deliveryBeforeCount: "", deliveryAfterCount: " porsiyadan boshlab",
    deliveryClarification: "Pulli yetkazib berish narxini buyurtmani kelishishda aniqlashtiramiz",
    orderTitle: ["Tushlikka", "buyurtma"],
    orderIntro: "Aloqa ma’lumotlaringiz va porsiyalar sonini kiriting — tushlik narxi avtomatik hisoblanadi",
    onePortion: "Bir porsiya", orderQuestions: "Buyurtma bo‘yicha savollar", phone: "Telefon", footer: "Kompaniyalar uchun tushlik",
    languageChanged: "O‘zbek tili tanlandi",
  },
};
