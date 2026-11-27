import test from "node:test";
import assert from "node:assert/strict";
import { normalizePhone, displayPhone, validateApplication, formatApplication, mergeApplicationErrors, localizeApplicationErrors, isApplicationErrorCode } from "./application.ts";
import { formCopy, intakeMessages, isIntakeErrorCode, portionWord, deliveryThreshold } from "./form-copy.ts";

const valid = { name: "O‘tkir Мухаммад", phone1: "+998 99 130-02-20", phone2: "", portions: "10", company: "" };

test("Uzbek phone input accepts copy/paste and local digits without hiding malformed input", () => {
  for (const input of ["991300220", "998991300220", "+998991300220", "+998 (99) 130-02-20"]) {
    assert.equal(normalizePhone(input), "+998991300220");
  }
  assert.equal(displayPhone("991300220"), "+998 99 130-02-20");
  for (const input of ["+7991300220", "abc991300220", "+99899", "++998991300220"]) {
    assert.equal(validateApplication({ ...valid, phone1: input }).ok, false);
  }
});

test("optional phone stays optional, while an incomplete second phone is rejected", () => {
  assert.equal(validateApplication(valid).ok, true);
  for (const phone2 of ["+998", "99", false, ["991300220"]]) {
    const result = validateApplication({ ...valid, phone2 });
    assert.equal(result.ok, false);
    assert.ok(result.errors.phone2);
  }
});

test("quantity rejects fractional, zero, negative, exponent strings, and unbounded values", () => {
  for (const portions of ["", "0", -1, "1.5", 1.5, "1e2", "Infinity", 10001, NaN]) {
    const result = validateApplication({ ...valid, portions });
    assert.equal(result.ok, false);
    assert.ok(result.errors.portions);
  }
  for (const portions of [1, "9", "10", "10000"]) {
    assert.equal(validateApplication({ ...valid, portions }).ok, true);
  }
});

test("lead export uses Tashkent calendar at the UTC day boundary and preserves exact labels", () => {
  const result = validateApplication({ ...valid, name: "  Самандар\nМансурхodjaev  ", company: "Belf\r\nGroup" });
  assert.equal(result.ok, true);
  assert.equal(formatApplication(result.data, new Date("2026-11-25T20:04:00.000Z")), [
    "26.11.2026|01:04",
    "ИМЯ - Самандар Мансурхodjaev",
    "НОМЕР 1 - +998 99 130-02-20",
    "НОМЕР 2 - —",
    "СКОЛЬКО ПОРЦИЙ - 10",
    "Название компании/если есть - Belf Group",
  ].join("\n"));
  assert.match(formatApplication({ ...result.data, company: "" }, new Date("2026-11-25T19:00:00Z")), /^26\.11\.2026\|00:00\n/);
  assert.match(formatApplication({ ...result.data, company: "" }, new Date()), /Название компании\/если есть - —$/);
});

test("structured types and practical text bounds are enforced", () => {
  for (const input of [null, [], {}, { ...valid, name: " " }, { ...valid, name: "x".repeat(101) }, { ...valid, company: "x".repeat(161) }, { ...valid, company: {} }]) {
    assert.equal(validateApplication(input).ok, false);
  }
});

test("names reject digits and punctuation-only input without excluding Uzbek names or initials", () => {
  for (const name of ["123", "Самандар7", "M3", "１２", "---", "...", "@name"]) {
    const result = validateApplication({ ...valid, name });
    assert.equal(result.ok, false);
    assert.ok(result.errors.name);
  }
  for (const name of ["O‘tkir", "Gʻayrat", "А", "Анна-Мария", "M.", "Oʼtkir", "D’Angelo"]) {
    assert.equal(validateApplication({ ...valid, name }).ok, true, name);
  }
});

test("explicit foreign phone codes never become a local nine-digit number", () => {
  for (const phone1 of ["+33 1 23 45 67", "+123456789", "abc991300220", "9981234567"]) {
    const result = validateApplication({ ...valid, phone1 });
    assert.equal(result.ok, false);
    assert.ok(result.errors.phone1);
  }
  assert.equal(validateApplication({ ...valid, phone1: "998123456" }).ok, true);
});

test("quantity feedback distinguishes missing, non-integer, below-minimum and above-maximum values", () => {
  for (const [portions, message] of [["", "Укажите количество"], ["3.5", "целое число"], ["3,5", "целое число"], ["1e2", "целое число"], ["0", "Минимум"], ["10001", "10 000"]]) {
    const result = validateApplication({ ...valid, portions });
    assert.equal(result.ok, false);
    assert.ok(result.errors.portions.includes(message));
  }
});

test("clearing a server error never suppresses current client validation errors", () => {
  const result = validateApplication({ ...valid, name: "123", phone1: "99", portions: "3.5" });
  assert.equal(result.ok, false);
  const merged = mergeApplicationErrors(result.errors, { name: undefined, phone1: "", portions: "   " });
  assert.deepEqual(merged, result.errors);
  assert.ok(merged.name);
  assert.ok(merged.phone1);
  assert.ok(merged.portions);
  const serverMessage = "Уточните номер телефона.";
  assert.deepEqual(mergeApplicationErrors(result.errors, {phone1: serverMessage}), {...result.errors, phone1: serverMessage});
  assert.deepEqual(mergeApplicationErrors({}, {name: undefined, phone1: ""}), {});
});

test("Russian and Uzbek validation produce the same stable field codes for every failure", () => {
  const cases = [
    [{ name: "" }, "name", "nameRequired"],
    [{ name: "a".repeat(101) }, "name", "nameTooLong"],
    [{ name: "Aziz1" }, "name", "nameDigits"],
    [{ name: "Aziz@" }, "name", "nameCharacters"],
    [{ phone1: "99" }, "phone1", "phone1Invalid"],
    [{ phone2: "99" }, "phone2", "phone2Invalid"],
    [{ company: false }, "company", "companyText"],
    [{ company: "a".repeat(161) }, "company", "companyTooLong"],
    [{ portions: "" }, "portions", "portionsRequired"],
    [{ portions: "3.5" }, "portions", "portionsInteger"],
    [{ portions: "0" }, "portions", "portionsMinimum"],
    [{ portions: "10001" }, "portions", "portionsMaximum"],
  ];
  for (const [override, field, code] of cases) {
    const ru = validateApplication({ ...valid, ...override }, "ru");
    const uz = validateApplication({ ...valid, ...override }, "uz");
    assert.equal(ru.ok, false);
    assert.equal(uz.ok, false);
    assert.equal(ru.errorCodes[field], code);
    assert.deepEqual(uz.errorCodes, ru.errorCodes);
    assert.deepEqual(localizeApplicationErrors(ru.errorCodes, "uz"), uz.errors);
    assert.deepEqual(localizeApplicationErrors(uz.errorCodes, "ru"), ru.errors);
    assert.notEqual(uz.errors[field], ru.errors[field]);
    assert.doesNotMatch(uz.errors[field], /[А-Яа-яЁё]|[.。…]$/u);
    assert.equal(isApplicationErrorCode(code), true);
  }
  for (const value of ["constructor", "toString", "unknown", null, 1]) assert.equal(isApplicationErrorCode(value), false);
});

test("Uzbek names, normalization, boundary quantities and stored lead format are identical across languages", () => {
  for (const name of ["O‘tkir", "G‘ayrat", "Ma’mura", "Gʻayrat", "Oʼtkir", "O'tkir", "G`ayrat"]) {
    for (const portions of ["1", "9", "10", "10000"]) {
      const input = { ...valid, name, phone1: "998991300220", portions };
      const ru = validateApplication(input, "ru");
      const uz = validateApplication(input, "uz");
      assert.equal(ru.ok, true);
      assert.deepEqual(uz, ru);
      assert.equal(formatApplication(uz.data, new Date("2026-11-25T20:04:00Z")), [
        "26.11.2026|01:04", `ИМЯ - ${name}`, "НОМЕР 1 - +998 99 130-02-20", "НОМЕР 2 - —", `СКОЛЬКО ПОРЦИЙ - ${Number(portions)}`, "Название компании/если есть - —",
      ].join("\n"));
    }
  }
});

test("Uzbek quantity wording stays singular and current-language failures contain no Russian fallback", () => {
  for (const count of [1, 2, 5, 10, 11, 21, 10000]) assert.equal(portionWord(count, "uz"), "porsiya");
  assert.equal(portionWord(1, "ru"), "порция");
  assert.equal(portionWord(2, "ru"), "порции");
  assert.equal(portionWord(11, "ru"), "порций");
  assert.match(deliveryThreshold(1, "uz"), /1 porsiya/);
  assert.match(deliveryThreshold(9, "uz"), /9 porsiya/);
  for (const code of Object.keys(intakeMessages.ru)) {
    assert.equal(isIntakeErrorCode(code), true);
    assert.ok(intakeMessages.uz[code]);
    assert.notEqual(intakeMessages.uz[code], intakeMessages.ru[code]);
    assert.doesNotMatch(intakeMessages.uz[code], /[А-Яа-яЁё]|[.。…]$/u);
  }
  for (const value of ["constructor", "toString", "unknown", undefined, {}]) assert.equal(isIntakeErrorCode(value), false);
  const copyValues = Object.values(formCopy.uz).flatMap(value => typeof value === "object" ? Object.values(value) : [value]);
  for (const value of copyValues) assert.doesNotMatch(value, /[А-Яа-яЁё]|[.。…]$/u);
});
