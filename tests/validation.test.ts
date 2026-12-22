import { test } from "node:test";
import assert from "node:assert/strict";
import { normDigits, normPhone, registerSchema, clientSchema, paymentSchema, appointmentSchema, PASSWORD } from "../lib/validation.ts";

test("تحويل الأرقام العربية والفارسية", () => {
  assert.equal(normDigits("٠١٢٣٤٥٦٧٨٩"), "0123456789");
  assert.equal(normDigits("۱۲۳"), "123");
});

test("أرقام الهاتف المصرية والدولية", () => {
  assert.equal(normPhone("01012345678"), "01012345678");
  assert.equal(normPhone("٠١١٢٣٤٥٦٧٨٩"), "01123456789");
  assert.equal(normPhone("+201512345678"), "01512345678");
  assert.equal(normPhone("00201212345678"), "01212345678");
  assert.equal(normPhone("010-1234-5678"), "01012345678");
  assert.equal(normPhone("+971501234567"), "+971501234567");
  assert.equal(normPhone(""), "");
  assert.equal(normPhone("0131234567"), null);
  assert.equal(normPhone("12345"), null);
});

test("كلمة المرور: ٨–٧٢ حرفًا، حرف ورقم، بلا مسافات طرفية", () => {
  assert.equal(PASSWORD.safeParse("abc12345").success, true);
  assert.equal(PASSWORD.safeParse("كلمةسر٢٠٢٦").success, true);
  assert.equal(PASSWORD.safeParse("short1").success, false);
  assert.equal(PASSWORD.safeParse("onlyletters").success, false);
  assert.equal(PASSWORD.safeParse("12345678").success, false);
  assert.equal(PASSWORD.safeParse(" abc12345").success, false);
  assert.equal(PASSWORD.safeParse("a1".repeat(37)).success, false);
});

test("التسجيل: تطابق كلمتي المرور والموافقة على الشروط", () => {
  const base = { name: "محمد", email: " Test@Example.com ", password: "abc12345", confirm: "abc12345", terms: "on" };
  const ok = registerSchema.safeParse(base);
  assert.equal(ok.success, true);
  if (ok.success) assert.equal(ok.data.email, "test@example.com");
  const mismatch = registerSchema.safeParse({ ...base, confirm: "abc123456" });
  assert.equal(mismatch.success, false);
  if (!mismatch.success) assert.deepEqual(mismatch.error.issues[0].path, ["confirm"]);
  assert.equal(registerSchema.safeParse({ ...base, terms: undefined }).success, false);
});

test("العميل: اسم مطلوب ورقم صالح", () => {
  assert.equal(clientSchema.safeParse({ name: "  ", billing_type: "piece" }).success, false);
  const r = clientSchema.safeParse({ name: "شركة النور", phone: "٠١٠١٢٣٤٥٦٧٨", billing_type: "piece" });
  assert.equal(r.success, true);
  if (r.success) assert.equal(r.data.phone, "01012345678");
  assert.equal(clientSchema.safeParse({ name: "س", phone: "123", billing_type: "piece" }).success, false);
});

test("الدفعة: مبلغ موجب وطريقة صحيحة", () => {
  const id = "3f1c2b8e-1d2a-4c5b-9e7f-0a1b2c3d4e5f";
  assert.equal(paymentSchema.safeParse({ client_id: id, amount: "٥٠٠", method: "cash", paid_at: "2026-12-01" }).success, true);
  assert.equal(paymentSchema.safeParse({ client_id: id, amount: "0", method: "cash", paid_at: "2026-12-01" }).success, false);
  assert.equal(paymentSchema.safeParse({ client_id: id, amount: "100", method: "paypal", paid_at: "2026-12-01" }).success, false);
});

test("الموعد: وقت بصيغة ٢٤ ساعة", () => {
  assert.equal(appointmentSchema.safeParse({ title: "اجتماع", date: "2026-12-20", time: "١٤:٣٠" }).success, true);
  assert.equal(appointmentSchema.safeParse({ title: "اجتماع", date: "2026-12-20", time: "25:00" }).success, false);
});

test("مفاتيح الإشعارات تُنظَّف مما يُنسخ معها", async () => {
  const { cleanKey, publicKeyBytes, pushErrorText, vapidSubject } = await import("../lib/vapid.ts");
  assert.equal(cleanKey(' "abc-_1="\n'), "abc-_1");
  assert.equal(cleanKey(undefined), "");
  assert.equal(cleanKey("VAPID_PRIVATE_KEY=abc"), "abc");
  const { createECDH } = await import("node:crypto");
  const pair = createECDH("prime256v1");
  pair.generateKeys();
  const pub = pair.getPublicKey("base64url");
  assert.deepEqual(Buffer.from(publicKeyBytes(pub)!), pair.getPublicKey());
  for (const bad of ["", pub.slice(0, 80), pair.getPrivateKey("base64url"), "مفتاح", `C${pub.slice(1)}`]) assert.equal(publicKeyBytes(bad), null);
  assert.match(pushErrorText("AbortError", true), /Brave/);
  assert.equal(vapidSubject("a@b.co"), "mailto:a@b.co");
  assert.equal(vapidSubject("https://example.com"), "https://example.com");
});
