import { describe, expect, it } from "vite-plus/test";

import {
  numericDigits,
  phoneFormValue,
  phoneLocalDigits,
} from "./input-format.ts";

describe("input formatting", () => {
  it("keeps only digits up to the maximum length", () => {
    expect(numericDigits("2026-0001abc", 8)).toBe("20260001");
    expect(numericDigits("917 123 4567", 10)).toBe("9171234567");
  });

  it("extracts the 10 local digits from stored phone numbers", () => {
    expect(phoneLocalDigits("+639171234567")).toBe("9171234567");
    expect(phoneLocalDigits("+63 917 555 0101")).toBe("9175550101");
    expect(phoneLocalDigits("09171234567")).toBe("9171234567");
    expect(phoneLocalDigits(null)).toBe("");
  });

  it("builds the stored phone value with the +63 prefix", () => {
    expect(phoneFormValue("9171234567")).toBe("+639171234567");
    expect(phoneFormValue("")).toBe("");
  });
});
