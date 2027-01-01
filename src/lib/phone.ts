/** Digits only, with a leading "+" kept. */
function compact(phone: string): string {
  return phone.replace(/(?!^\+)\D/g, "");
}

/** Loose on purpose: enough digits to dial, and nothing but the characters
 * people write phone numbers with. */
export function isValidPhone(phone: string): boolean {
  if (!/^\+?[\d\s().-]+$/.test(phone.trim())) return false;
  const digits = phone.replace(/\D/g, "").length;
  return digits >= 9 && digits <= 15;
}

export function telUrl(phone: string): string {
  return `tel:${compact(phone.trim())}`;
}

/** WhatsApp only takes international numbers, so a local one ("050-…") gets
 * Israel's code in place of its leading 0. */
export function whatsappUrl(phone: string): string {
  const digits = phone.replace(/\D/g, "").replace(/^00/, "");
  return `https://wa.me/${digits.startsWith("0") ? `972${digits.slice(1)}` : digits}`;
}
