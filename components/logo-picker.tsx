"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { LOGO_SIDE, logoBox, logoUrl } from "@/lib/logo";

/**
 * يصغّر الصورة داخل المتصفح إلى WebP (أو PNG حيث لا يدعمه المتصفح) قبل رفعها:
 * الشعار من كاميرا الجوال قد يكون ٥ ميجابايت، وما نحتاجه أقل من ٥٠ ك.ب. الشفافية محفوظة.
 */
export async function shrinkLogo(file: File): Promise<File | null> {
  if (!file.type.startsWith("image/") || file.size > 20 * 1024 * 1024) return null;
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth || LOGO_SIDE, h = img.naturalHeight || LOGO_SIDE;
    // ملف SVG لا يفقد جودته بالتكبير، فنرسمه كبيرًا. غيره لا نكبّره
    const fit = (LOGO_SIDE * 2) / Math.max(w, h);
    const k = file.type === "image/svg+xml" ? fit : Math.min(1, fit);
    const draw = (cw: number, ch: number) => {
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(cw));
      c.height = Math.max(1, Math.round(ch));
      const ctx = c.getContext("2d")!;
      ctx.imageSmoothingQuality = "high";
      return { c, ctx };
    };
    const full = draw(w * k, h * k);
    full.ctx.drawImage(img, 0, 0, full.c.width, full.c.height);
    const { box, white } = logoBox(full.ctx.getImageData(0, 0, full.c.width, full.c.height).data, full.c.width, full.c.height);
    const s = Math.min(1, LOGO_SIDE / Math.max(box.w, box.h));
    const { c: canvas, ctx } = draw(box.w * s, box.h * s);
    if (white) {
      ctx.fillStyle = "#06044B";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(full.c, box.x, box.y, box.w, box.h, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.92));
    return blob && new File([blob], blob.type === "image/webp" ? "logo.webp" : "logo.png", { type: blob.type });
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
export const LOGO_ERROR = "تعذّرت قراءة الصورة. جرّب PNG أو JPG.";

/** خانة الشعار داخل نموذج العميل: ترسل الملف المصغّر باسم logo، أو logo_remove عند الحذف */
export function LogoPicker({ path }: { path?: string | null }) {
  const pick = useRef<HTMLInputElement>(null);
  const out = useRef<HTMLInputElement>(null);
  const [src, setSrc] = useState(logoUrl(path));
  const [removed, setRemoved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => () => void (src?.startsWith("blob:") && URL.revokeObjectURL(src)), [src]);

  return (
    <div>
      <span className="mb-1.5 block text-sm font-semibold">شعار العميل</span>
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => pick.current?.click()}
          aria-label={src ? "تغيير الشعار" : "اختيار الشعار"}
          className={`grid size-20 shrink-0 place-items-center overflow-hidden rounded-2xl bg-white transition active:scale-95 ${src ? "border border-line-2" : "border-2 border-dashed border-line-2 text-b-600 hover:border-[color:var(--color-b-400)] hover:bg-b-50"}`}
        >
          {busy ? (
            <Loader2 className="size-6 animate-spin" aria-hidden />
          ) : src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt="" width={80} height={80} className="size-full object-contain p-2" />
          ) : (
            <ImagePlus className="size-7" aria-hidden />
          )}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => pick.current?.click()} disabled={busy}>
              {src ? "تغيير" : "اختر صورة"}
            </button>
            {src && (
              <button
                type="button"
                className="btn btn-ghost btn-sm !text-bad-ink hover:!bg-bad-bg"
                onClick={() => {
                  out.current!.files = new DataTransfer().files;
                  setSrc(null);
                  setRemoved(!!path);
                }}
              >
                <Trash2 className="size-4" aria-hidden /> إزالة
              </button>
            )}
          </div>
          {error ? (
            <p role="alert" className="mt-1.5 text-[13px] text-bad-ink">
              {error}
            </p>
          ) : (
            <p className="mt-1.5 text-[13px] text-ink-3">يفضَّل PNG بخلفية شفافة.</p>
          )}
        </div>
      </div>
      <input
        ref={pick}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-label="صورة الشعار"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          setBusy(true);
          setError("");
          const small = await shrinkLogo(f);
          setBusy(false);
          if (!small) return setError(LOGO_ERROR);
          const box = new DataTransfer();
          box.items.add(small);
          out.current!.files = box.files;
          setSrc(URL.createObjectURL(small));
          setRemoved(false);
        }}
      />
      <input ref={out} type="file" name="logo" hidden />
      {removed && <input type="hidden" name="logo_remove" value="1" />}
    </div>
  );
}
