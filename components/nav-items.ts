import { ArrowLeftRight, Banknote, Bell, CalendarDays, Coins, CalendarPlus, ChartColumn, HandCoins, LayoutGrid, ListChecks, ListPlus, Package, PackagePlus, Receipt, ReceiptText, Rows3, Settings, TrendingUp, UserPlus, Users, UsersRound, Wallet, type LucideIcon } from "lucide-react";
import type { AddKind } from "./form-host";

export const NAV: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/", label: "الرئيسية", icon: LayoutGrid },
  { href: "/tasks", label: "المهام", icon: ListChecks },
  { href: "/clients", label: "العملاء", icon: Users },
  { href: "/money", label: "الحسابات", icon: Wallet },
  { href: "/packages", label: "الباقات", icon: Package },
  { href: "/calendar", label: "التقويم", icon: CalendarDays },
  { href: "/team", label: "الفريق", icon: UsersRound },
  { href: "/reports", label: "التقارير", icon: ChartColumn },
];
/** أقسام الحسابات؛ تظهر تبويبات أعلى صفحاتها */
export const MONEY_TABS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/money", label: "الملخص", icon: TrendingUp },
  { href: "/money/dues", label: "التحصيل", icon: HandCoins },
  { href: "/money/expenses", label: "المصروفات", icon: Receipt },
  { href: "/money/salaries", label: "المرتبات", icon: Banknote },
  { href: "/money/cash", label: "الخزنة", icon: Coins },
];
export const ALL_PAGES = [...NAV, ...MONEY_TABS.slice(1), { href: "/notifications", label: "الإشعارات", icon: Bell }, { href: "/settings", label: "الإعدادات", icon: Settings }];

/** acc: يظهر بعد تشغيل 006_accounting.sql فقط */
export const QUICK_ADD: ({ label: string; icon: LucideIcon; acc?: boolean } & ({ kind: AddKind; href?: undefined } | { kind?: undefined; href: string }))[] = [
  { kind: "task", label: "مهمة جديدة", icon: ListPlus },
  { href: "/tasks/bulk", label: "عدة مهام دفعة واحدة", icon: Rows3 },
  { kind: "payment", label: "تسجيل دفعة", icon: HandCoins },
  { kind: "client", label: "عميل جديد", icon: UserPlus },
  { kind: "appointment", label: "موعد جديد", icon: CalendarPlus },
  { kind: "expense", label: "مصروف جديد", icon: ReceiptText },
  { kind: "entry", label: "سلفة أو مكافأة أو خصم", icon: Banknote, acc: true },
  { kind: "move", label: "دخل آخر أو سحب أو تحويل", icon: ArrowLeftRight, acc: true },
  { kind: "package", label: "باقة جديدة", icon: PackagePlus },
];
