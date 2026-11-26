import { describe, expect, it } from "vitest";
import { checkNumber, formatNumberRu, parseNumberRu } from "../../src/ui/number";

describe("parseNumberRu", () => {
  it.each([
    ["12", 12],
    ["12,5", 12.5],
    ["12.5", 12.5],
    [" 1 500 ", 1500],
    [",5", 0.5],
    ["-3", -3],
  ])("%s → %s", (raw, value) => expect(parseNumberRu(raw)).toBe(value));

  it.each(["", "abc", "1,2,3", "12м", "Infinity", "NaN", "1e3", "--1"])("«%s» отклоняется", (raw) => expect(parseNumberRu(raw)).toBeNull());
});

describe("checkNumber", () => {
  it("округляет до заданных знаков", () => {
    expect(checkNumber("15,256", { decimals: 2 })).toEqual({ ok: true, value: 15.26 });
    expect(checkNumber("100,4", { decimals: 0 })).toEqual({ ok: true, value: 100 });
  });

  it("проверяет пределы с единицей", () => {
    expect(checkNumber("0,5", { min: 1, max: 100, unit: "м", decimals: 2 })).toEqual({ ok: false, message: "Не меньше 1 м" });
    expect(checkNumber("150", { min: 1, max: 100, unit: "м" })).toEqual({ ok: false, message: "Не больше 100 м" });
  });

  it("сообщает о пустом и неверном вводе", () => {
    expect(checkNumber("", {})).toEqual({ ok: false, message: "Введите число" });
    expect(checkNumber("пять", {})).toEqual({ ok: false, message: "Введите число, например 12,5" });
  });

  it("пустое необязательное поле допустимо", () => {
    const r = checkNumber("", { required: false });
    expect(r.ok && Number.isNaN(r.value)).toBe(true);
  });
});

it("formatNumberRu пишет запятую", () => {
  expect(formatNumberRu(12.5)).toBe("12,5");
  expect(formatNumberRu(1500)).toBe("1500");
});
