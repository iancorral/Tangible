import { describe, expect, it } from "vitest";
import { foldText, matchesClient } from "./search";

const vania = { name: "Vania Peña", phone: "6145550176" };

describe("matchesClient", () => {
  it.each(["Vania", "vania peña", "Vania Pena", "pena", "PEÑA", "pena vania", "van pe", "5550176", "614 555 0176"])(
    "encuentra a Vania con %j",
    (term) => expect(matchesClient(vania, term)).toBe(true)
  );

  it("ignora acentos en ambos sentidos", () => {
    expect(matchesClient({ name: "Inés Chávez", phone: "6145550178" }, "ines chavez")).toBe(true);
    expect(matchesClient({ name: "Maria Lopez", phone: "6140000000" }, "María López")).toBe(true);
  });

  it.each(["Vanessa", "Aurora", "12", "xyz"])("no confunde con %j", (term) => {
    expect(matchesClient(vania, term)).toBe(false);
  });
});

it("foldText normaliza mayúsculas, acentos y espacios", () => {
  expect(foldText("  Vania   PEÑA ")).toBe("vania pena");
});
