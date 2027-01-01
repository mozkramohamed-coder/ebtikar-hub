/** أسماء كل الأنواع. «سلفة» و«أدوات» لم يعد الموظف يطلبهما؛ بقيا لعرض الطلبات القديمة عند صاحب النشاط */
export const REQUEST_TYPES = {
  leave: "إجازة",
  advance: "سلفة",
  tools: "أدوات أو اشتراك",
  deadline: "تمديد موعد تسليم",
  other: "طلب آخر",
} as const;
export type RequestType = keyof typeof REQUEST_TYPES;
/** ما يستطيع الموظف طلبه ورؤيته في «طلباتي» */
export const ASK_TYPES = ["leave", "deadline", "other"] as const satisfies readonly RequestType[];
export type AskType = (typeof ASK_TYPES)[number];
export type RequestStatus = "pending" | "approved" | "rejected" | "cancelled";

export const REQUEST_STATUS: Record<RequestStatus, [string, string]> = {
  pending: ["بانتظار الرد", "bg-warn-bg text-warn-ink"],
  approved: ["موافَق عليه", "bg-ok-bg text-ok-ink"],
  rejected: ["مرفوض", "bg-bad-bg text-bad-ink"],
  cancelled: ["أُلغي", "bg-surface-2 text-ink-2"],
};

export interface MemberRequest {
  id: string;
  type: RequestType;
  details: string;
  date_from: string | null;
  date_to: string | null;
  amount: number | null;
  status: RequestStatus;
  reply: string | null;
  decided_at: string | null;
  created_at: string;
}
export const REQUEST_COLS = "id, type, details, date_from, date_to, amount, status, reply, decided_at, created_at";
/** سقف للطلبات المعلّقة حتى لا تمتلئ قائمة المدير بالتكرار */
export const MAX_PENDING = 10;
