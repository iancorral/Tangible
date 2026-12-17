import { describe, expect, it } from "vitest";
import { formatPhone, maskPhone, normalizePhone } from "./phone";

describe("normalizePhone", () => {
  it.each([
    ["6145550176", "6145550176"],
    ["526145550176", "6145550176"],
    ["5216145550176", "6145550176"],
    ["(614) 555-0176", "6145550176"],
  ])("%j → %j", (input, expected) => expect(normalizePhone(input)).toBe(expected));

  it("devuelve null cuando no alcanza para identificar a alguien", () => {
    expect(normalizePhone("5550176")).toBeNull();
    expect(normalizePhone(null)).toBeNull();
  });

  it("nunca recorta un número que no reconoce", () => {
    expect(normalizePhone("0016145550176")).toBe("0016145550176");
  });
});

it("formatea y enmascara", () => {
  expect(formatPhone("6145550176")).toBe("614 555 0176");
  expect(maskPhone("6145550176")).toBe("••• ••• 0176");
});
