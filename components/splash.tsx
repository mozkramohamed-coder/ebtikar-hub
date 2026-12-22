/** يُعلّم الجلسة قبل أول رسم حتى لا تتكرر الحركة مع كل تحميل للصفحة */
const ONCE = `try{sessionStorage.ebBooted?document.documentElement.dataset.booted="1":sessionStorage.ebBooted="1"}catch(e){document.documentElement.dataset.booted="1"}`;
const ARC = "M0 632 A630 630 0 0 1 1260 632 L1050 632 A420 420 0 0 0 210 632 Z";

/** شاشة فتح التطبيق المثبّت: الشعار يُرسم، ثم تظهر المهمة والعملة. الحركة في globals.css */
export function Splash() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: ONCE }} />
      <div className="splash" aria-hidden>
        <svg viewBox="76 74 360 340">
          <mask id="splash-arc" maskUnits="userSpaceOnUse" x="-20" y="-20" width="1300" height="680">
            <path className="s-arc" pathLength={1} d="M105 660 V632 A525 525 0 0 1 1155 632 V660" fill="none" stroke="#fff" strokeWidth="230" />
          </mask>
          <g transform="translate(76 74) scale(0.285714)">
            <path fill="#fff" opacity="0.07" d={ARC} />
            <path fill="#fff" mask="url(#splash-arc)" d={ARC} />
            <path className="s-arrow" fill="#fff" d="M639 277 L840 638 L639 530 L440 636 Z" />
          </g>
          <g transform="translate(118 290) scale(1.24)">
            <g className="s-task">
              <rect width="100" height="100" rx="28" fill="#5146E1" />
              <path className="s-check" pathLength={1} d="M29 52 L44 67 L72 36" fill="none" stroke="#fff" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
          <g transform="translate(270 290) scale(1.24)">
            <g className="s-coin">
              <circle cx="50" cy="50" r="50" fill="#62E98A" />
              <path d="M65 36C62 30 56.5 28 50 28C41 28 35 32 35 39C35 55 65 45 65 61C65 68 59 72 50 72C43 72 37.5 70 34.5 64M50 19V28M50 72V81" fill="none" stroke="#06044B" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
        </svg>
      </div>
    </>
  );
}
