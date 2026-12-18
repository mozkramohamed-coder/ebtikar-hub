import Link from "next/link";
import { Mark } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-page p-6 text-center">
      <div>
        <Mark className="mx-auto size-20" />
        <p className="mt-6 text-6xl font-bold text-b-600 num">٤٠٤</p>
        <h1 className="mt-2 text-2xl font-bold">الصفحة غير موجودة</h1>
        <p className="mt-2 text-ink-3">ربما نُقلت أو حُذفت، أو أن الرابط غير صحيح.</p>
        <Link href="/" className="btn btn-primary mt-6">
          العودة للرئيسية
        </Link>
      </div>
    </main>
  );
}
