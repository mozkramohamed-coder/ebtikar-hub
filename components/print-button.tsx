"use client";
import { Printer } from "lucide-react";
export function PrintButton() {
  return (
    <button className="btn btn-secondary" onClick={() => window.print()}>
      <Printer className="size-[18px]" /> طباعة / PDF
    </button>
  );
}
