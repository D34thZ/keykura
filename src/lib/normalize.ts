// Data-free so client components can import it without pulling a catalog into the bundle.
/** Lowercase, drop ™ ® ©, strip Latin accents (Thai marks are left alone). */
export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[™®©]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}
