import { describe, expect, it } from "vitest";
import { isValidPhone, telUrl, whatsappUrl } from "./phone";

describe("phone", () => {
  it("accepts the usual ways of writing a number and rejects the rest", () => {
    for (const ok of ["050-123-4567", "0501234567", "+972 50 123 4567"]) {
      expect(isValidPhone(ok)).toBe(true);
    }
    for (const bad of ["12345", "דנה", "050-123-4567 x2", "1".repeat(16)]) {
      expect(isValidPhone(bad)).toBe(false);
    }
  });

  it("builds dial links without the separators", () => {
    expect(telUrl("050-123-4567")).toBe("tel:0501234567");
    expect(telUrl("+972 50-123-4567")).toBe("tel:+972501234567");
  });

  it("builds WhatsApp links with the country code", () => {
    const expected = "https://wa.me/972501234567";
    expect(whatsappUrl("050-123-4567")).toBe(expected);
    expect(whatsappUrl("+972 50 123 4567")).toBe(expected);
    expect(whatsappUrl("00972501234567")).toBe(expected);
  });
});
