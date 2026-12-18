"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="ar" dir="rtl">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100dvh", margin: 0, background: "#f5f6fb", color: "#0c0b3a" }}>
        <div style={{ textAlign: "center", padding: 24 }}>
          <h1 style={{ fontSize: 22 }}>حدث خطأ غير متوقع</h1>
          <p style={{ color: "#5b5f7a" }}>حاول مرة أخرى بعد قليل.</p>
          <button onClick={reset} style={{ marginTop: 16, background: "#5146e1", color: "#fff", border: 0, borderRadius: 12, padding: "12px 22px", fontSize: 15, cursor: "pointer" }}>
            إعادة المحاولة
          </button>
        </div>
      </body>
    </html>
  );
}
