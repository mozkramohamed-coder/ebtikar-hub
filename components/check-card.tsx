"use client";

/** خيار نعم أو لا بعنوان وشرح قصير، والبطاقة كلها تُضغط */
export function CheckCard({ name, title, text, checked, onChange }: { name: string; title: string; text: string; checked?: boolean; onChange?: (on: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line-2 p-3 transition hover:border-[color:var(--color-b-300)] has-checked:border-[color:var(--color-b-600)] has-checked:bg-b-50">
      <input type="checkbox" name={name} defaultChecked={checked} onChange={onChange && ((e) => onChange(e.target.checked))} className="mt-1 size-4 accent-b-600" />
      <span className="text-sm">
        <b className="block">{title}</b>
        <span className="text-[13px] text-ink-3">{text}</span>
      </span>
    </label>
  );
}
