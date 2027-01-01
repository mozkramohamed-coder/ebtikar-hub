export type TaskStatus = "todo" | "doing" | "review" | "done";
export type TaskType = string; // design | photo | video | web | other | custom
export type Method = "cash" | "vodafone" | "instapay" | "bank";
export type BillingType = "piece" | "monthly";
export type ClientKind = "company" | "person";

export interface Client {
  id: string;
  name: string;
  phone: string | null;
  field: string | null;
  billing_type: BillingType;
  monthly_fee: number | null;
  notes: string | null;
  archived: boolean;
  created_at: string;
  // تفاصيل 005_clients_strategy.sql؛ غير موجودة قبل تشغيله
  kind?: ClientKind | null;
  contact_name?: string | null;
  email?: string | null;
  website?: string | null;
  address?: string | null;
  about?: string | null;
  /** يوم الدفع من كل شهر */
  pay_day?: number | null;
  logo_path?: string | null;
}

export interface Task {
  id: string;
  client_id: string;
  package_id: string | null;
  title: string;
  type: TaskType;
  status: TaskStatus;
  price: number;
  hours: number;
  due_date: string | null;
  notes: string | null;
  created_at: string;
  completed_at: string | null;
  /** الموظف المسؤول، إن أُسندت المهمة لأحد */
  assignment?: Assignment;
}

export interface Assignment {
  member_id: string;
  name: string;
  brief: string | null;
  show_client: boolean;
}

export interface Member {
  id: string;
  name: string;
  email: string;
  active: boolean;
  created_at: string;
  title?: string | null;
  job_description?: string | null;
}

export interface Package {
  id: string;
  client_id: string;
  name: string;
  price: number;
  status: "active" | "done";
  created_at: string;
  completed_at: string | null;
}

export interface Payment {
  id: string;
  client_id: string;
  task_id: string | null;
  package_id: string | null;
  amount: number;
  method: Method;
  paid_at: string; // YYYY-MM-DD
  note: string | null;
  created_at: string;
}

export interface Expense {
  id: string;
  title: string;
  category: string | null;
  amount: number;
  monthly: boolean;
  spent_at: string;
  created_at: string;
}

export interface Appointment {
  id: string;
  client_id: string | null;
  title: string;
  starts_at: string; // ISO
  notes: string | null;
  created_at: string;
}

export interface Profile {
  id: string;
  display_name: string | null;
  business_name: string | null;
  monthly_goal: number | null;
}
