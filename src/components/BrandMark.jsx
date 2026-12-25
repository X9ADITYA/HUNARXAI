import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';

export function SoftwareSymbol({ className = 'w-9 h-9' }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="11" fill="#1B2559" />
      <path
        d="M9.5 11V29M20 11V29M9.5 20H20"
        stroke="#FFFFFF"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M24 13L34 27M34 13L24 27"
        stroke="#FF7A45"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CompanyMonogram({ code, accent, size = 'md' }) {
  const sizeClass =
    size === 'sm'
      ? 'w-8 h-8 text-xs rounded-lg'
      : size === 'lg'
        ? 'w-12 h-12 text-sm rounded-xl'
        : 'w-10 h-10 text-xs rounded-xl';

  return (
    <div
      className={`${sizeClass} shrink-0 flex items-center justify-center font-display font-extrabold tracking-tight text-white select-none shadow-sm`}
      style={{ backgroundColor: accent }}
      aria-hidden="true"
    >
      {code}
    </div>
  );
}

export function SafeImage({ src, alt, className = '', fallbackTitle }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#EEF3FF] via-[#FFF3ED] to-[#ECFAF4] dark:from-[#1B2648] dark:via-[#141E3A] dark:to-[#102438] text-[#3B4C86] dark:text-[#B5C2EA] p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <ShieldCheck className="w-7 h-7 text-[#2554E8] opacity-80" />
        {fallbackTitle && (
          <span className="text-xs font-semibold line-clamp-2 max-w-[200px]">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
