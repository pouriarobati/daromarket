/** Converts Persian (۰-۹) and Arabic-Indic (٠-٩) digits to ASCII digits; other text is unchanged. */
export function latinDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));
}
