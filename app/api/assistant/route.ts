import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { makeTools, TOOL_LABELS } from "@/lib/ai-tools";
import { fmtDateFull, fmtWeekday, todayCairo } from "@/lib/format";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MODEL = "claude-opus-5-5";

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

  if (!process.env.ANTHROPIC_API_KEY)
    return Response.json({ error: "المساعد الذكي غير مفعّل بعد. أضف مفتاح ANTHROPIC_API_KEY في إعدادات الخادم." }, { status: 503 });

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
  const client = new Anthropic();
  const enc = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(ctrl) {
      const send = (e: Ev) => {
        try {
          ctrl.enqueue(enc.encode(JSON.stringify(e) + "\n"));
        } catch {
          /* أُغلق الاتصال */
        }
      };
      const params = {
        model: MODEL,
        max_tokens: 8000,
        max_iterations: 8,
        stream: true as const,
        thinking: { type: "adaptive" as const },
        output_config: { effort: "medium" as const },
        // عند رفض النموذج، يعيد الخادم المحاولة تلقائيًا بنموذج بديل مناسب
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default" as const,
        system: system(name, todayCairo()),
        tools,
        messages: history.map((m) => ({ role: m.role, content: m.content })),
      };
      let runner = client.beta.messages.toolRunner(params, { signal: req.signal });
      let stop: string | undefined;
      try {
        for (let attempt = 0; ; attempt++) {
          try {
            for await (const turn of runner) {
              for await (const ev of turn) {
                if (ev.type === "content_block_start" && ev.content_block.type === "tool_use") send({ t: "tool", v: TOOL_LABELS[ev.content_block.name] ?? "يعمل" });
                if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") send({ t: "text", v: ev.delta.text });
              }
              const msg = await turn.finalMessage();
              attempt = 0;
              stop = msg.stop_reason ?? undefined;
              if (msg.stop_reason === "max_tokens" && msg.content.some((b) => b.type === "tool_use")) throw new Error("TRUNCATED");
              if (msg.stop_reason === "refusal") break;
            }
            break;
          } catch (err) {
            // انقطاع أثناء البث أو مدخلات أداة غير قابلة للقراءة: نعيد الدور مرتين كحد أقصى
            if (req.signal.aborted || err instanceof Anthropic.APIError || (err as Error).message === "TRUNCATED" || attempt >= 2) throw err;
            runner = client.beta.messages.toolRunner({ ...runner.params }, { signal: req.signal });
          }
        }
        if (stop === "refusal") send({ t: "text", v: "\n\nعذرًا، لا أستطيع المساعدة في هذا الطلب." });
        if (changed) send({ t: "changed" });
        send({ t: "done", stop });
      } catch (err) {
        if (req.signal.aborted) return;
        console.error("[assistant]", err instanceof Anthropic.APIError ? `${err.status} ${err.message}` : err);
        const status = err instanceof Anthropic.APIError ? err.status : 0;
        send({
          t: "error",
          v:
            status === 429 || status === 529
              ? "المساعد مشغول حاليًا. حاول بعد دقيقة."
              : status === 401
                ? "مفتاح المساعد الذكي غير صالح. راجع إعدادات الخادم."
                : (err as Error).message === "TRUNCATED"
                  ? "الطلب أطول من اللازم. جرّب تقسيمه إلى طلبات أصغر."
                  : "حدث خطأ أثناء الرد. حاول مرة أخرى.",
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
