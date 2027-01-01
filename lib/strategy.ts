import type { DeliveryFile } from "./work";

/** استراتيجية العميل: أقسام نصية وملفات، مشتركة بين المتصفح والخادم */
export interface StrategySection {
  title: string;
  body: string;
}
export interface Strategy {
  sections: StrategySection[];
  files: DeliveryFile[];
  updated_at: string | null;
}
export const EMPTY_STRATEGY: Strategy = { sections: [], files: [], updated_at: null };
export const MAX_SECTIONS = 20;
export const MAX_SECTION_TITLE = 80;
export const MAX_SECTION_BODY = 6000;
export const MAX_STRATEGY_FILES = 20;

/** أقسام مقترحة عند البدء: العنوان ونص مساعد داخل الخانة */
export const SECTION_IDEAS: [string, string][] = [
  ["الأهداف", "ما الذي يريد العميل تحقيقه، وخلال أي مدة؟"],
  ["الجمهور المستهدف", "من نخاطب؟ العمر والمكان والاهتمامات"],
  ["الرسالة ونبرة الصوت", "ماذا نقول، وبأي أسلوب؟"],
  ["المنصات", "أين ننشر، ولماذا؟"],
  ["خطة المحتوى", "أنواع المحتوى وعدد المنشورات"],
  ["الجدول الزمني", "المراحل ومواعيدها"],
  ["مؤشرات النجاح", "كيف نقيس النتيجة؟"],
];

export const hasStrategy = (s: Pick<Strategy, "sections" | "files"> | null | undefined) => !!s && (s.sections.length > 0 || s.files.length > 0);
/** مجلد ملفات الاستراتيجية داخل مخزن صاحب النشاط */
export const strategyKey = (clientId: string) => `client-${clientId}`;

export interface ShareSettings {
  token: string;
  active: boolean;
  show_strategy: boolean;
  show_tasks: boolean;
  show_dues: boolean;
  message: string | null;
  viewed_at: string | null;
}
export const SHARE_COLS = "token, active, show_strategy, show_tasks, show_dues, message, viewed_at";
