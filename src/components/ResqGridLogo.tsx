export function ResqGridLogo({ size = 30, showWordmark = true }: { size?: number; showWordmark?: boolean }) {
  return (
    <div className="inline-flex items-center gap-2.5 shrink-0 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect
          x="1.5"
          y="1.5"
          width="33"
          height="33"
          rx="9"
          fill="url(#resq-bg)"
          stroke="#0284C7"
          strokeOpacity="0.22"
          strokeWidth="1.2"
        />
        {/* Precision emergency routing network lines */}
        <path
          d="M11 11H25V25H11V11Z"
          stroke="#0EA5E9"
          strokeOpacity="0.32"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        {/* Stylised geometric emergency cross / routing corridor */}
        <path
          d="M18 7.5V28.5M7.5 18H28.5"
          stroke="url(#resq-stroke)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* Interlocking diagonal supply-chain bridge */}
        <path
          d="M11.5 11.5L18 18L24.5 11.5"
          stroke="#0284C7"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Corner logistics nodes */}
        <circle cx="11" cy="11" r="2.2" fill="#0284C7" />
        <circle cx="25" cy="11" r="2.2" fill="#06B6D4" />
        <circle cx="11" cy="25" r="2.2" fill="#06B6D4" />
        <circle cx="25" cy="25" r="2.2" fill="#0284C7" />
        <circle cx="18" cy="18" r="2.8" fill="#FFFFFF" stroke="#0369A1" strokeWidth="1.8" />
        <defs>
          <linearGradient id="resq-bg" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
            <stop stopColor="#F0F9FF" />
            <stop offset="1" stopColor="#E0F2FE" />
          </linearGradient>
          <linearGradient id="resq-stroke" x1="7.5" y1="7.5" x2="28.5" y2="28.5" gradientUnits="userSpaceOnUse">
            <stop stopColor="#0369A1" />
            <stop offset="1" stopColor="#0891B2" />
          </linearGradient>
        </defs>
      </svg>
      {showWordmark && (
        <span className="font-semibold tracking-tight text-slate-900 text-[17px] leading-none whitespace-nowrap">
          SAH<span className="text-sky-600">AYA</span>
        </span>
      )}
    </div>
  );
}
