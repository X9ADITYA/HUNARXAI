export function SoftwareSymbol({ className = 'w-9 h-9' }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <rect width="40" height="40" rx="11" fill="#1B2559" />
      <path d="M9.5 11V29M20 11V29M9.5 20H20" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
      <path d="M24 13L34 27M34 13L24 27" stroke="#FF7A45" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}
