import { linkParts } from "@/lib/work";

/** نص بأسطره كما كُتب، والروابط فيه قابلة للضغط */
export function RichText({ text, className = "" }: { text: string; className?: string }) {
  return (
    <p className={`whitespace-pre-wrap leading-7 wrap-anywhere ${className}`}>
      {linkParts(text).map((p, i) =>
        p.href ? (
          <a key={i} href={p.href} target="_blank" rel="noopener noreferrer" className="link" dir="ltr">
            {p.text}
          </a>
        ) : (
          p.text
        ),
      )}
    </p>
  );
}
