"use client";

import { createContext, useContext, type ReactNode } from "react";

export interface Opt {
  id: string;
  name: string;
  client_id?: string;
  /** عميل مؤرشف أو باقة منتهية: لا يظهر في القوائم إلا إذا كان مختارًا بالفعل */
  hidden?: boolean;
}
export interface DueOpt {
  key: string;
  client_id: string;
  title: string;
  remaining: number;
}
export interface StaffOpt extends Opt {
  member_id: string | null;
  /** شهور صُرف مرتبها (الأخيرة فقط) */
  paid: string[];
}
/** خيارات النماذج: تُحمَّل مرة واحدة في التخطيط العام وتقرؤها كل النماذج */
export interface AppOpts {
  clients: Opt[];
  packages: Opt[];
  types: string[];
  dues: DueOpt[];
  /** الموظفون؛ الموقوف hidden */
  team: Opt[];
  /** من يتقاضى مرتبًا؛ المتوقف hidden */
  staff: StaffOpt[];
  today: string;
  /** ملف 005_clients_strategy.sql شُغّل، فتظهر الحقول الجديدة */
  hub: boolean;
  /** ملف 006_accounting.sql شُغّل، فتظهر المرتبات والخزنة */
  acc: boolean;
}

const Ctx = createContext<AppOpts>({ clients: [], packages: [], types: [], dues: [], team: [], staff: [], today: "", hub: false, acc: false });
export const AppProvider = ({ value, children }: { value: AppOpts; children: ReactNode }) => <Ctx.Provider value={value}>{children}</Ctx.Provider>;
export const useApp = () => useContext(Ctx);
