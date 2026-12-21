"use client";
import { Printer } from "lucide-react";
export function PrintButton({ primary = false }: { primary?: boolean }) {
  return (
    <button type="button" className={`btn ${primary ? "btn-primary" : "btn-secondary"}`} onClick={() => window.print()}>
      <Printer className="size-[18px]" aria-hidden /> طباعة / PDF
    </button>
  );
}
