import { ApiError, GoogleGenAI, type Content, type Part } from "@google/genai";
import { z } from "zod";
import { toJSONSchema } from "zod/v4";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { makeTools, TOOL_LABELS, type AiTool } from "@/lib/ai-tools";
import { fmtDateFull, fmtWeekday, todayCairo } from "@/lib/format";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// يمكن تحديده من متغير البيئة GEMINI_MODEL. إن لم يكن متاحًا لهذا المفتاح نختار تلقائيًا أحدث نموذج Flash متاح.
let model = process.env.GEMINI_MODEL || "gemini-flash-latest";
let modelChecked = false;

/** يختار أحدث نموذج Flash مستقر يدعم المحادثة من قائمة النماذج المتاحة للمفتاح */
async function pickModel(ai: GoogleGenAI) {
  const names: string[] = [];
  for await (const m of await ai.models.list({ config: { pageSize: 200 } })) {
    if (m.name && m.supportedActions?.includes("generateContent")) names.push(m.name.replace(/^models\//, ""));
  }
  const ok = names.filter((n) => /flash/.test(n) && !/lite|image|tts|live|audio|embed|learnlm|robotics|computer/.test(n));
  const ver = (n: string) => Number(n.match(/(\d+(?:\.\d+)?)/)?.[1] ?? 0);
  const rank = (n: string) => (/preview|exp/.test(n) ? 0 : 1);
  ok.sort((x, y) => rank(y) - rank(x) || ver(y) - ver(x) || x.length - y.length);
  console.info("[assistant] models:", ok.slice(0, 8).join(", "));
  if (!ok.length) throw new Error("NO_MODEL");
  return ok[0];
}
const MAX_TURNS = 8;
const BLOCKED = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION"]);

/** مخطط JSON لمدخلات الأداة (بدون الحقول التي لا يحتاجها النموذج) */
function jsonSchema(s: AiTool["inputSchema"]) {
  const { $schema: _, ...rest } = toJSONSchema(s) as Record<string, unknown>;
  return rest;
}

/** يتحقق من المدخلات قبل التنفيذ، ويحوّل أي خطأ إلى رسالة يفهمها النموذج */
async function runTool(t: AiTool | undefined, args: unknown): Promise<Record<string, unknown>> {
  if (!t) return { error: "أداة غير معروفة." };
  const input = t.inputSchema.safeParse(args ?? {});
  if (!input.success) return { error: `مدخلات غير صالحة: ${input.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("؛ ")}` };
  try {
    const out = await t.run(input.data);
    try {
      return { output: JSON.parse(out) };
    } catch {
      return { output: out };
    }
  } catch (e) {
    return { error: (e as Error).message || "تعذّر التنفيذ." };
  }
}

const Body = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(4000) }))
    .min(1)
    .max(30),
});

/** أحداث تُرسل للمتصفح سطرًا سطرًا (NDJSON). لا نرسل التفكير ولا مدخلات الأدوات. */
type Ev = { t: "text"; v: string } | { t: "tool"; v: string } | { t: "changed" } | { t: "done"; stop?: string } | { t: "error"; v: string };

function system(name: string, today: string) {
  return `أنت «مساعد ابتكار»، مساعد ذكي داخل منصة لإدارة أعمال المستقلين: العملاء، المهام، الباقات، الدفعات، المصروفات، والمواعيد.
تتحدث بالعربية الفصحى المبسطة، بإيجاز ووضوح. المستخدم: ${name}.
اليوم ${fmtWeekday(today)} ${fmtDateFull(today)} (${today})، والتوقيت توقيت القاهرة، والعملة الجنيه المصري (ج.م).

قواعد العمل:
- استخدم الأدوات للحصول على الأرقام؛ لا تخمّن أي رقم أو اسم.
- عند الإضافة أو التعديل: نفّذ مباشرة إذا كانت المعلومات الأساسية واضحة (العميل والعنوان للمهمة، العميل والمبلغ للدفعة)، ثم أكّد ما تم في سطر واحد. إذا نقصت معلومة أساسية فاسأل عنها بدل اختراعها.
- لا تضف عميلًا جديدًا إلا إذا طلب المستخدم ذلك.
- حوّل التواريخ النسبية («بكرة»، «الخميس الجاي») إلى تواريخ فعلية بناءً على تاريخ اليوم.
- اعرض المبالغ بالأرقام العربية مع «ج.م»، والقوائم في نقاط قصيرة. لا تستخدم جداول Markdown.
- إن فشلت أداة، اشرح السبب للمستخدم ببساطة واقترح الخطوة التالية.
- لا تتحدث عن تفاصيل تقنية داخلية (الأدوات، قواعد البيانات، المعرّفات).`;
}

export async function POST(req: Request) {
  const sb = await supabaseServer();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) return Response.json({ error: "انتهت الجلسة. سجّل الدخول مرة أخرى." }, { status: 401 });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || parsed.data.messages.at(-1)?.role !== "user") return Response.json({ error: "رسالة غير صالحة." }, { status: 400 });

  if (!process.env.GEMINI_API_KEY)
    return Response.json({ error: "المساعد الذكي غير مفعّل بعد. أضف مفتاح GEMINI_API_KEY في إعدادات الخادم." }, { status: 503 });

  // حد يومي لكل مستخدم (يُحسب في قاعدة البيانات)
  const limit = Number(process.env.AI_DAILY_LIMIT || 60);
  const { data: used, error: usageErr } = await sb.rpc("bump_ai_usage");
  if (usageErr) return Response.json({ error: "تعذّر بدء المحادثة. حاول بعد قليل." }, { status: 500 });
  if (Number(used) > limit) return Response.json({ error: `وصلت للحد اليومي (${limit} رسالة). يتجدد الحد غدًا.` }, { status: 429 });

  const { data: prof } = await sb.from("profiles").select("display_name").eq("id", user.id).maybeSingle();
  const name = prof?.display_name || user.email?.split("@")[0] || "المستخدم";

  // آخر ١٦ رسالة فقط، ويجب أن تبدأ برسالة من المستخدم
  let history = parsed.data.messages.slice(-16);
  while (history.length && history[0].role !== "user") history = history.slice(1);

  let changed = false;
  const tools = makeTools({ sb, userId: user.id, changed: () => (changed = true) });
  const byName = new Map(tools.map((t) => [t.name, t]));
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { apiVersion: "v1beta" } });
  const enc = new TextEncoder();

  const config = {
    systemInstruction: system(name, todayCairo()),
    maxOutputTokens: 8000,
    abortSignal: req.signal,
    tools: [{ functionDeclarations: tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: jsonSchema(t.inputSchema) })) }],
  };
  const contents: Content[] = history.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));

  const stream = new ReadableStream<Uint8Array>({
    async start(ctrl) {
      const send = (e: Ev) => {
        try {
          ctrl.enqueue(enc.encode(JSON.stringify(e) + "\n"));
        } catch {
          /* أُغلق الاتصال */
        }
      };
      let stop: string | undefined;
      try {
        for (let turn = 0; ; turn++) {
          if (turn >= MAX_TURNS) throw new Error("TOO_MANY_STEPS");
          // نعيد محاولة الدور مرتين كحد أقصى إذا انقطع قبل أن يصل منه أي نص
          let parts: Part[] = [];
          for (let attempt = 0; ; attempt++) {
            parts = [];
            let streamed = false;
            try {
              const res = await ai.models.generateContentStream({ model, contents, config });
              for await (const chunk of res) {
                const cand = chunk.candidates?.[0];
                if (cand?.finishReason) stop = cand.finishReason;
                for (const p of cand?.content?.parts ?? []) {
                  parts.push(p); // نحفظ الأجزاء كما هي (ومعها توقيعات التفكير) لإرسالها في الدور التالي
                  if (p.thought) continue;
                  if (p.text) {
                    streamed = true;
                    send({ t: "text", v: p.text });
                  }
                }
                if (chunk.promptFeedback?.blockReason) stop = "SAFETY";
              }
              break;
            } catch (err) {
              // النموذج غير موجود لهذا المفتاح: نختار نموذجًا متاحًا مرة واحدة ونعيد المحاولة
              if (err instanceof ApiError && err.status === 404 && !modelChecked && !streamed) {
                modelChecked = true;
                model = await pickModel(ai);
                continue;
              }
              if (req.signal.aborted || err instanceof ApiError || streamed || attempt >= 2) throw err;
            }
          }

          const calls = parts.filter((p) => p.functionCall);
          if (!calls.length) break;
          contents.push({ role: "model", parts });

          const responses: Part[] = [];
          for (const { functionCall: fc } of calls) {
            const t = byName.get(fc!.name ?? "");
            if (t) send({ t: "tool", v: TOOL_LABELS[t.name] ?? "يعمل" });
            responses.push({ functionResponse: { id: fc!.id, name: fc!.name, response: await runTool(t, fc!.args) } });
          }
          contents.push({ role: "user", parts: responses });
        }
        if (stop && BLOCKED.has(stop)) send({ t: "text", v: "\n\nعذرًا، لا أستطيع المساعدة في هذا الطلب." });
        if (stop === "MAX_TOKENS") send({ t: "text", v: "\n\n(توقف الرد لأنه طويل. اطلب الباقي في رسالة جديدة.)" });
        if (changed) send({ t: "changed" });
        send({ t: "done", stop });
      } catch (err) {
        if (req.signal.aborted) return;
        const status = err instanceof ApiError ? err.status : 0;
        const msg = (err as Error).message ?? "";
        console.error("[assistant]", status, msg);
        send({
          t: "error",
          v:
            status === 429
              ? "وصلت لحد الاستخدام المجاني للمساعد الآن. حاول بعد دقيقة، أو غدًا إن كان الحد اليومي قد انتهى."
              : status === 503 || status === 500
                ? "المساعد مشغول حاليًا. حاول بعد دقيقة."
                : (status === 400 || status === 401 || status === 403) && /api key|permission|unauth/i.test(msg)
                  ? "مفتاح المساعد الذكي غير صالح. راجع إعدادات الخادم."
                  : msg === "TOO_MANY_STEPS"
                    ? "الطلب يحتاج خطوات كثيرة. جرّب تقسيمه إلى طلبات أصغر."
                    : `حدث خطأ أثناء الرد. حاول مرة أخرى. (رمز الخطأ: ${status || "—"})`,
        });
        if (changed) send({ t: "changed" });
      } finally {
        if (changed) revalidatePath("/", "layout");
        try {
          ctrl.close();
        } catch {
          /* مغلق بالفعل */
        }
      }
    },
  });

  return new Response(stream, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" },
  });
}
