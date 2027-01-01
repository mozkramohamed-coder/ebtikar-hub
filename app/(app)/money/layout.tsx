import { MoneyTabs } from "@/components/money/tabs";

/** العنوان والتبويبات خارج الصفحات، فلا تختفي أثناء التحميل */
export default function MoneyLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <h1 className="mb-3 text-2xl font-bold text-ink md:mb-4 md:text-[28px] md:leading-10">الحسابات</h1>
      <MoneyTabs />
      {children}
    </>
  );
}
