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
/** خيارات النماذج: تُحمَّل مرة واحدة في التخطيط العام وتقرؤها كل النماذج */
export interface AppOpts {
  clients: Opt[];
  packages: Opt[];
  types: string[];
  dues: DueOpt[];
  /** الموظفون؛ الموقوف hidden */
  team: Opt[];
  today: string;
  /** ملف 005_clients_strategy.sql شُغّل، فتظهر الحقول الجديدة */
  hub: boolean;
}

const Ctx = createContext<AppOpts>({ clients: [], packages: [], types: [], dues: [], team: [], today: "", hub: false });
export const AppProvider = ({ value, children }: { value: AppOpts; children: ReactNode }) => <Ctx.Provider value={value}>{children}</Ctx.Provider>;
export const useApp = () => useContext(Ctx);
