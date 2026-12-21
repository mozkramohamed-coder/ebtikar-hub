import { fmtNum } from "./format";

/** رابط واتساب للرقم المصري (01…) أو الدولي (+…) */
export const waLink = (phone: string, text?: string) => `https://wa.me/${phone.startsWith("+") ? phone.slice(1) : `2${phone}`}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

/** رسالة تذكير مهذبة فيها تفاصيل البنود المستحقة */
export function duesText(client: string, items: { title: string; remaining: number }[], total: number, business?: string | null): string {
  const lines = items.slice(0, 12).map((x) => `• ${x.title}: ${fmtNum(x.remaining, 2)} ج.م`);
  if (items.length > 12) lines.push(`• وبنود أخرى (${fmtNum(items.length - 12)})`);
  return [`مرحبًا ${client}،`, "نذكّركم بالمبالغ المستحقة لدينا:", "", ...lines, "", `الإجمالي: ${fmtNum(total, 2)} ج.م`, "", `شكرًا لتعاملكم معنا.${business ? `\n${business}` : ""}`].join("\n");
}
