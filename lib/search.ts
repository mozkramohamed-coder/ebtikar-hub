import { toLatinDigits } from "./validation";

/** يوحّد أشكال الحروف العربية والأرقام: «أحمد» = «احمد»، «هوية» = «هويه»، «٤» = «4» */
export const normAr = (s: string) =>
  toLatinDigits(s)
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/[ىئ]/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/\s+/g, " ")
    .trim();

/** كل كلمات البحث موجودة في النص بأي ترتيب */
export function matches(hay: string, q: string): boolean {
  const h = normAr(hay);
  return normAr(q)
    .split(" ")
    .every((w) => h.includes(w));
}
