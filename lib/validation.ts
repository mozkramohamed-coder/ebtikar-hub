import { z } from "zod";
import { todayCairo, validDate } from "./format";
import { REQUEST_TYPES, type RequestType } from "./requests";
import { normUrl } from "./work";

/** يحوّل الأرقام العربية/الفارسية إلى إنجليزية فقط */
export function toLatinDigits(s: string): string {
  return s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/** للأرقام والمبالغ: يحوّل الأرقام ويزيل الفواصل والمسافات */
export function normDigits(s: string): string {
  return toLatinDigits(s).replace(/[٬,،\s]/g, "").replace(/٫/g, ".");
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** هاتف مصري 01xxxxxxxxx أو دولي +<كود><رقم> */
export function normPhone(raw: string): string | null {
  let s = normDigits(raw).replace(/[-()]/g, "");
  if (!s) return "";
  if (s.startsWith("00")) s = `+${s.slice(2)}`;
  if (s.startsWith("+20")) s = `0${s.slice(3)}`;
  else if (/^20 ?1\d{9}$/.test(s)) s = `0${s.slice(2)}`;
  if (/^01[0125]\d{8}$/.test(s)) return s;
  if (/^\+[1-9]\d{6,14}$/.test(s)) return s;
  return null;
}

/** رسالة «مطلوب» بالمذكر والمؤنث */
const req = (label: string) => `${label} ${/ة$|^قيمة|^كلمة/.test(label.split(" ")[0]) ? "مطلوبة" : "مطلوب"}`;

const text = (label: string, max: number) =>
  z
    .string({ error: req(label) })
    .transform(clean)
    .pipe(z.string().min(1, req(label)).max(max, `${label} يجب ألا يتجاوز ${max} حرفًا`));

const optText = (label: string, max: number) =>
  z
    .string()
    .optional()
    .transform((v) => (v ? clean(v) : ""))
    .pipe(z.string().max(max, `${label} يجب ألا يتجاوز ${max} حرفًا`))
    .transform((v) => v || null);

/** نص طويل يحافظ على الأسطر */
const longText = (label: string, max: number) =>
  z
    .string()
    .optional()
    .transform((v) => (v ?? "").replace(/\r\n/g, "\n").trim())
    .pipe(z.string().max(max, `${label} يجب ألا تتجاوز ${max} حرفًا`))
    .transform((v) => v || null);

const amount = (label: string, { min = 0, max = 10_000_000, required = true } = {}) =>
  z
    .string()
    .optional()
    .transform((v) => normDigits(v ?? ""))
    .refine((v) => !required || v !== "", req(label))
    .refine((v) => v === "" || /^\d+(\.\d{1,2})?$/.test(v), `${label} يجب أن يكون رقمًا صحيحًا (حتى منزلتين عشريتين)`)
    .transform((v) => (v === "" ? 0 : Number(v)))
    .refine((n) => n >= min, min > 0 ? `${label} يجب أن يكون أكبر من صفر` : `${label} لا يمكن أن يكون سالبًا`)
    .refine((n) => n <= max, `${label} أكبر من المسموح`);

const METHOD = z.enum(["cash", "vodafone", "instapay", "bank"], { error: "اختر طريقة الدفع" });
const MONTH = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "اختر الشهر");
const check = z
  .string()
  .optional()
  .transform((v) => v === "on");

const date = (label: string, required = false) =>
  z
    .string()
    .optional()
    .transform((v) => (v ?? "").trim())
    .refine((v) => !required || v !== "", req(label))
    .refine((v) => v === "" || validDate(v), `${label} غير صحيح`)
    .transform((v) => v || null);

/** يوم دخل أو خرج فيه المال فعلًا، فلا يكون في المستقبل */
const paidDay = (label: string) => date(label, true).refine((v) => !v || v <= todayCairo(), "هذا التاريخ لم يأتِ بعد");

const uuid = (label: string) => z.string().uuid(`اختر ${label}`);
const optUuid = z
  .string()
  .optional()
  .transform((v) => v || null)
  .pipe(z.string().uuid("قيمة غير صحيحة").nullable());

export const EMAIL = z
  .string()
  .transform((v) => v.trim().toLowerCase())
  .pipe(z.string().min(1, "البريد الإلكتروني مطلوب").max(254, "البريد الإلكتروني طويل جدًا").email("اكتب بريدًا إلكترونيًا صحيحًا مثل name@example.com"));

/** 8–72 حرفًا، حرف ورقم على الأقل، بلا مسافات في البداية أو النهاية */
export const PASSWORD = z
  .string()
  .min(8, "كلمة المرور يجب أن تكون ٨ أحرف على الأقل")
  .max(72, "كلمة المرور يجب ألا تتجاوز ٧٢ حرفًا")
  .refine((v) => /\p{L}/u.test(v) && /\d/.test(normDigits(v)), "كلمة المرور يجب أن تحتوي على حرف ورقم على الأقل")
  .refine((v) => v === v.trim(), "احذف المسافات من بداية كلمة المرور أو نهايتها");

export function passwordStrength(v: string): 0 | 1 | 2 | 3 {
  if (!v) return 0;
  let s = 0;
  if (v.length >= 8) s++;
  if (/\p{L}/u.test(v) && /\d/.test(v)) s++;
  if (v.length >= 12 || /[^\p{L}\d]/u.test(v)) s++;
  return Math.min(3, s) as 0 | 1 | 2 | 3;
}

export const loginSchema = z.object({ email: EMAIL, password: z.string().min(1, "كلمة المرور مطلوبة").max(72) });

export const registerSchema = z
  .object({
    name: text("الاسم", 80),
    email: EMAIL,
    password: PASSWORD,
    confirm: z.string(),
    terms: z.literal("on", { error: "يجب الموافقة على الشروط وسياسة الخصوصية" }),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "كلمتا المرور غير متطابقتين" });

export const resetSchema = z
  .object({ password: PASSWORD, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "كلمتا المرور غير متطابقتين" });

export const changePasswordSchema = z
  .object({ current: z.string().min(1, "اكتب كلمة المرور الحالية"), password: PASSWORD, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "كلمتا المرور غير متطابقتين" });

const optEmail = z
  .string()
  .optional()
  .transform((v) => (v ?? "").trim().toLowerCase())
  .refine((v) => !v || (v.length <= 254 && z.string().email().safeParse(v).success), "اكتب بريدًا إلكترونيًا صحيحًا مثل name@example.com")
  .transform((v) => v || null);

const optUrl = z
  .string()
  .optional()
  .transform((v, ctx) => {
    if (!v?.trim()) return null;
    const u = normUrl(v);
    if (u) return u;
    ctx.addIssue({ code: "custom", message: "الرابط غير صحيح. مثال: example.com" });
    return z.NEVER;
  });

/** أعمدة 005_clients_strategy.sql: لا تُحفظ إلا إن أرسلها النموذج */
export const CLIENT_EXTRA = ["kind", "contact_name", "email", "website", "address", "about", "pay_day"] as const;

export const clientSchema = z
  .object({
    name: text("اسم العميل", 80),
    phone: z
      .string()
      .optional()
      .transform((v, ctx) => {
        const p = normPhone(v ?? "");
        if (p === null) {
          ctx.addIssue({ code: "custom", message: "رقم الهاتف غير صحيح. مثال: 01012345678 أو +971501234567" });
          return z.NEVER;
        }
        return p || null;
      }),
    field: optText("المجال", 80),
    billing_type: z.enum(["piece", "monthly"], { error: "اختر نوع التعامل" }),
    monthly_fee: amount("قيمة الاشتراك الشهري", { required: false }),
    notes: optText("الملاحظات", 2000),
    kind: z
      .string()
      .optional()
      .transform((v) => (v === "company" || v === "person" ? v : null)),
    contact_name: optText("اسم المسؤول", 80),
    email: optEmail,
    website: optUrl,
    address: optText("العنوان", 200),
    about: longText("النبذة", 2000),
    pay_day: z
      .string()
      .optional()
      .transform((v) => normDigits(v ?? ""))
      .refine((v) => v === "" || (/^\d{1,2}$/.test(v) && Number(v) >= 1 && Number(v) <= 31), "اختر يومًا من ١ إلى ٣١")
      .transform((v) => (v ? Number(v) : null)),
  })
  .refine((v) => v.billing_type !== "monthly" || v.monthly_fee > 0, { path: ["monthly_fee"], message: "اكتب قيمة الاشتراك الشهري" });

export const taskSchema = z.object({
  title: text("عنوان المهمة", 160),
  client_id: uuid("العميل"),
  package_id: optUuid,
  type: text("نوع المهمة", 40),
  status: z.enum(["todo", "doing", "review", "done"]).default("todo"),
  price: amount("السعر", { required: false }),
  hours: amount("الساعات", { required: false, max: 9999 }),
  due_date: date("الموعد النهائي"),
  notes: optText("الملاحظات", 2000),
});

export const assignSchema = z.object({
  assignee: optUuid,
  brief: longText("التعليمات", 4000),
  show_client: z
    .string()
    .optional()
    .transform((v) => v === "on"),
});

/** نموذج المهمة: بيانات المهمة ومعها الإسناد */
export const taskFormSchema = taskSchema.extend(assignSchema.shape);

const job = { title: optText("المسمى الوظيفي", 80), job_description: longText("الوصف الوظيفي", 4000) };
export const memberSchema = z.object({ name: text("اسم الموظف", 80), email: EMAIL, ...job });
export const memberEditSchema = z.object({ name: text("اسم الموظف", 80), ...job });

/** طلب الموظف: الإجازة تحتاج تاريخًا، والسلفة تحتاج مبلغًا */
export const requestSchema = z
  .object({
    type: z.string().refine((v): v is RequestType => Object.hasOwn(REQUEST_TYPES, v), "اختر نوع الطلب"),
    details: longText("التفاصيل", 2000).refine((v) => !!v, "اكتب تفاصيل الطلب"),
    date_from: date("تاريخ البداية"),
    date_to: date("تاريخ النهاية"),
    amount: amount("المبلغ", { required: false, max: 1_000_000 }),
  })
  .refine((v) => v.type !== "leave" || v.date_from, { path: ["date_from"], message: "حدّد أول يوم في الإجازة" })
  .refine((v) => !v.date_from || !v.date_to || v.date_to >= v.date_from, { path: ["date_to"], message: "تاريخ النهاية قبل تاريخ البداية" })
  .refine((v) => v.type !== "advance" || v.amount > 0, { path: ["amount"], message: "اكتب المبلغ المطلوب" });

export const packageSchema = z.object({
  name: text("اسم الباقة", 120),
  client_id: uuid("العميل"),
  price: amount("سعر الباقة"),
});

export const paymentSchema = z.object({
  client_id: uuid("العميل"),
  amount: amount("المبلغ", { min: 0.01 }),
  method: METHOD,
  paid_at: date("تاريخ الدفع", true),
  target: z
    .string()
    .optional()
    .transform((v) => v ?? ""),
  note: optText("الملاحظة", 500),
});

export const expenseSchema = z
  .object({
    title: text("بند المصروف", 120),
    category: optText("التصنيف", 60),
    amount: amount("المبلغ", { min: 0.01 }),
    monthly: check,
    spent_at: date("التاريخ", true),
    method: METHOD.optional(),
    unpaid: check,
  })
  .refine((v) => !v.method || v.unpaid || v.spent_at! <= todayCairo(), { path: ["spent_at"], message: "هذا التاريخ لم يأتِ بعد. إن لم تدفعه فاختر «لم أدفعه بعد»" });

// ---------- الحسابات (006_accounting.sql) ----------
export const staffSchema = z.object({
  name: text("الاسم", 80),
  title: optText("الوظيفة", 80),
  salary: amount("الراتب"),
  started_on: date("تاريخ البداية", true),
  member_id: optUuid,
  show_slip: check,
});

export const entrySchema = z.object({
  staff_id: uuid("الموظف"),
  kind: z.enum(["advance", "bonus", "deduction"], { error: "اختر النوع" }),
  amount: amount("المبلغ", { min: 0.01 }),
  month: MONTH,
  on_date: paidDay("التاريخ"),
  method: METHOD.optional().transform((v) => v ?? "cash"),
  note: optText("السبب", 500),
  request_id: optUuid,
});

export const payslipSchema = z
  .object({
    staff_id: uuid("الموظف"),
    month: MONTH,
    base: amount("الراتب"),
    bonus: amount("المكافأة", { required: false }),
    deduction: amount("الخصم", { required: false }),
    advance: amount("خصم السلفة", { required: false }),
    method: METHOD,
    paid_at: paidDay("تاريخ الصرف"),
    note: optText("الملاحظة", 500),
  })
  .refine((v) => v.base + v.bonus - v.deduction - v.advance >= -0.001, { path: ["deduction"], message: "الخصومات أكبر من الراتب" });

export const moveSchema = z
  .object({
    kind: z.enum(["income", "draw", "deposit", "transfer"], { error: "اختر نوع الحركة" }),
    title: optText("البيان", 120),
    amount: amount("المبلغ", { min: 0.01 }),
    method: METHOD,
    to_method: z
      .string()
      .optional()
      .transform((v) => v || null)
      .pipe(METHOD.nullable()),
    moved_at: paidDay("التاريخ"),
  })
  .refine((v) => v.kind !== "transfer" || v.to_method, { path: ["to_method"], message: "اختر إلى أين حوّلت المبلغ" })
  .refine((v) => v.kind !== "transfer" || v.to_method !== v.method, { path: ["to_method"], message: "اختر مكانًا مختلفًا" })
  .transform((v) => ({ ...v, to_method: v.kind === "transfer" ? v.to_method : null }));

const balance = (label: string) => amount(label, { required: false, max: 1_000_000_000 });
export const balancesSchema = z.object({ cash: balance("المبلغ"), vodafone: balance("المبلغ"), instapay: balance("المبلغ"), bank: balance("المبلغ") });

export const appointmentSchema = z.object({
  title: text("عنوان الموعد", 160),
  client_id: optUuid,
  date: date("التاريخ", true),
  time: z
    .string()
    .transform((v) => normDigits(v))
    .pipe(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "اختر وقتًا صحيحًا")),
  notes: optText("الملاحظات", 1000),
});

export const profileSchema = z.object({
  display_name: text("الاسم", 80),
  business_name: optText("اسم النشاط", 80),
  monthly_goal: amount("الهدف الشهري", { required: false }),
});

export type FieldErrors = Record<string, string>;

export function fieldErrors(e: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const i of e.issues) {
    const k = String(i.path[0] ?? "_");
    if (!out[k]) out[k] = i.message;
  }
  return out;
}

/** FormData → كائن نصوص (الحقول المكررة تأخذ أول قيمة) */
export const formObject = (fd: FormData) => {
  const o: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string" && !(k in o)) o[k] = v;
  return o;
};

/** المخططات المتاحة للفحص الفوري في المتصفح (نفس قواعد الخادم) */
export const SCHEMAS = {
  login: loginSchema,
  register: registerSchema,
  reset: resetSchema,
  changePassword: changePasswordSchema,
  forgot: z.object({ email: EMAIL }),
  client: clientSchema,
  task: taskFormSchema,
  assign: assignSchema,
  member: memberSchema,
  memberEdit: memberEditSchema,
  request: requestSchema,
  package: packageSchema,
  payment: paymentSchema,
  expense: expenseSchema,
  staff: staffSchema,
  entry: entrySchema,
  payslip: payslipSchema,
  move: moveSchema,
  balances: balancesSchema,
  appointment: appointmentSchema,
  profile: profileSchema,
} as const;
export type SchemaName = keyof typeof SCHEMAS;
