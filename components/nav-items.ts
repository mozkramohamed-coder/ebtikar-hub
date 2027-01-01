import { Bell, CalendarDays, CalendarPlus, ChartColumn, HandCoins, LayoutGrid, ListChecks, ListPlus, Package, PackagePlus, Receipt, ReceiptText, Rows3, Settings, UserPlus, Users, UsersRound, Wallet, type LucideIcon } from "lucide-react";
import type { FormKind } from "./form-host";

export const NAV: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/", label: "الرئيسية", icon: LayoutGrid },
  { href: "/tasks", label: "المهام", icon: ListChecks },
  { href: "/clients", label: "العملاء", icon: Users },
  { href: "/money", label: "المالية", icon: Wallet },
  { href: "/packages", label: "الباقات", icon: Package },
  { href: "/expenses", label: "المصروفات", icon: Receipt },
  { href: "/calendar", label: "التقويم", icon: CalendarDays },
  { href: "/team", label: "الفريق", icon: UsersRound },
  { href: "/reports", label: "التقارير", icon: ChartColumn },
];
export const ALL_PAGES = [...NAV, { href: "/notifications", label: "الإشعارات", icon: Bell }, { href: "/settings", label: "الإعدادات", icon: Settings }];

export const QUICK_ADD: ({ label: string; icon: LucideIcon } & ({ kind: Exclude<FormKind, "assign" | "creds">; href?: undefined } | { kind?: undefined; href: string }))[] = [
  { kind: "task", label: "مهمة جديدة", icon: ListPlus },
  { href: "/tasks/bulk", label: "عدة مهام دفعة واحدة", icon: Rows3 },
  { kind: "payment", label: "تسجيل دفعة", icon: HandCoins },
  { kind: "client", label: "عميل جديد", icon: UserPlus },
  { kind: "appointment", label: "موعد جديد", icon: CalendarPlus },
  { kind: "expense", label: "مصروف جديد", icon: ReceiptText },
  { kind: "package", label: "باقة جديدة", icon: PackagePlus },
];
