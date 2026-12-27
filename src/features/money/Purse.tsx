/** Novčanik s kovanicama za ekran bez unosa. */
export const Purse = () => (
  <svg viewBox="0 0 210 132" aria-hidden="true" className="money-purse mb-2 h-[132px] w-[210px]">
    <g stroke="var(--solid)" strokeWidth="3">
      <circle cx="72" cy="34" r="25" fill="var(--n5)" />
      <circle cx="138" cy="34" r="25" fill="var(--n4)" />
      <circle cx="105" cy="28" r="26" fill="var(--n6)" />
      <rect x="28" y="42" width="154" height="88" rx="20" fill="var(--n2)" />
      <rect x="131" y="72" width="59" height="30" rx="13" fill="var(--n3)" />
    </g>
    <path d="M112 21a10 10 0 100 14M92 26h13M92 31h13" fill="none" stroke="var(--g6)" strokeWidth="2.2" strokeLinecap="round" />
    <circle cx="148" cy="87" r="4.500" fill="var(--n6)" />
    <path d="M44 56h92" stroke="var(--n5)" strokeWidth="1.6" strokeDasharray="1 6" strokeLinecap="round" />
  </svg>
)
