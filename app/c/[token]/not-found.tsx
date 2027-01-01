import { Logo } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-page p-6 text-center">
      <div>
        <Logo className="mx-auto h-14 w-auto" />
        <h1 className="mt-8 text-2xl font-bold">الرابط غير متاح</h1>
        <p className="mt-2 max-w-sm leading-7 text-ink-2">ربما تغيّر الرابط أو أُوقف. اطلب الرابط الجديد ممن أرسله إليك.</p>
      </div>
    </main>
  );
}
