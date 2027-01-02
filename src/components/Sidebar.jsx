import { BookOpen, Briefcase, Building2, ClipboardCheck, House, Moon, Sun, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SoftwareSymbol } from './BrandMark';

const ITEMS = [
  { to: '/student', label: 'navHome', Icon: House },
  { to: '/student/tests', label: 'navTests', Icon: ClipboardCheck },
  { to: '/student/jobs', label: 'navJobs', Icon: Building2 },
  { to: '/student/applications', label: 'navApplications', Icon: Briefcase },
  { to: '/student/learn', label: 'navLearning', Icon: BookOpen },
  { to: '/student/profile', label: 'navProfile', Icon: UserRound },
];

export function Sidebar({ current, t, darkMode, onToggleTheme, user }) {
  const theme = darkMode ? t.lightMode : t.darkMode;
  const ThemeIcon = darkMode ? Sun : Moon;

  return (
    <aside
      aria-label="Primary navigation"
      className="fixed inset-x-0 bottom-0 z-30 flex h-[68px] flex-col border-t border-[#DDE5FA] bg-white dark:border-[#233159] dark:bg-[#111A33] md:inset-y-0 md:left-0 md:right-auto md:h-auto md:w-[244px] md:border-r md:border-t-0"
    >
      <Link
        to="/student"
        title="HunarX"
        className="hidden h-[72px] shrink-0 items-center gap-3 border-b border-[#E5ECFC] px-5 dark:border-[#233159] md:flex"
      >
        <SoftwareSymbol className="h-9 w-9 shrink-0" />
        <span className="flex flex-col leading-none">
          <span className="font-display text-[18px] font-extrabold tracking-[-0.03em] text-[#1B2559] dark:text-white">
            Hunar<span className="text-[#2554E8] dark:text-[#7DA4FF]">X</span>
          </span>
          <span className="mt-1 text-[10.5px] font-semibold text-[#F96432]">{t.brandTagline}</span>
        </span>
      </Link>

      <nav aria-label="Sidebar navigation" className="hidden flex-1 space-y-1 overflow-y-auto px-3.5 py-5 md:block">
        <p className="hidden px-3 pb-1.5 text-[11px] font-bold text-[#6B79A8] dark:text-[#8495C7] md:block">
          {t.menuTitle}
        </p>
        {ITEMS.map(({ to, label, Icon }) => (
          <Link
            key={to}
            to={to}
            title={t[label]}
            aria-label={t[label]}
            aria-current={current === to ? 'page' : undefined}
            className={`flex min-h-12 items-center justify-center gap-2.5 rounded-xl border-l-4 text-sm font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F96432] md:justify-start md:px-3 ${
              current === to
                ? 'border-l-[#F96432] bg-[#2554E8] text-white shadow-[0_8px_18px_-10px_rgba(37,84,232,0.75)]'
                : 'border-l-transparent text-[#34406B] hover:bg-[#ECF1FF] hover:text-[#1B2559] dark:text-[#B9C5EB] dark:hover:bg-[#1D2B52] dark:hover:text-white'
            }`}
          >
            <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            <span className="hidden truncate md:inline">{t[label]}</span>
          </Link>
        ))}
      </nav>

      <nav
        aria-label="Mobile navigation"
        className="flex h-full items-center gap-1 overflow-x-auto px-2 md:hidden"
      >
        {ITEMS.map(({ to, label, Icon }) => (
          <Link
            key={to}
            to={to}
            aria-label={t[label]}
            aria-current={current === to ? 'page' : undefined}
            className={`flex h-[56px] min-w-[68px] shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-2 text-[10px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F96432] ${
              current === to
                ? 'bg-[#2554E8] text-white shadow-[0_6px_14px_-8px_rgba(37,84,232,0.8)]'
                : 'text-[#475586] hover:bg-[#F4F7FF] dark:text-[#A8B7E3] dark:hover:bg-[#1C2A50]'
            }`}
          >
            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
            <span className="max-w-[76px] truncate">{t[label]}</span>
          </Link>
        ))}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme}
          className="flex h-[56px] min-w-[68px] shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-2 text-[10px] font-semibold text-[#475586] hover:bg-[#F4F7FF] dark:text-[#A8B7E3] dark:hover:bg-[#1C2A50]"
        >
          <ThemeIcon className="h-[18px] w-[18px]" aria-hidden="true" />
          <span className="max-w-[76px] truncate">{theme}</span>
        </button>
      </nav>

      <div className="hidden shrink-0 space-y-2 border-t border-[#E5ECFC] p-2 dark:border-[#233159] md:block md:p-3">
        <button
          type="button"
          onClick={onToggleTheme}
          title={theme}
          aria-label={theme}
          className="flex min-h-11 w-full items-center justify-center gap-2.5 rounded-xl text-[12.5px] font-semibold text-[#475586] hover:bg-[#EEF3FF] dark:text-[#A8B7E3] dark:hover:bg-[#1C2A50] md:justify-start md:px-3"
        >
          <ThemeIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="hidden md:inline">{theme}</span>
        </button>
        {user && (
          <Link
            to="/student/profile"
            title={user.candidateCode ?? t.navProfile}
            className="flex min-h-11 items-center justify-center gap-2.5 rounded-xl border border-[#DCE4F9] bg-[#F4F7FF] p-2 dark:border-[#2A3C6E] dark:bg-[#192547] md:justify-start"
          >
            <UserRound className="h-5 w-5 shrink-0 text-[#2554E8]" aria-hidden="true" />
            <span className="hidden min-w-0 md:block">
              {user.name && <span className="block truncate text-[12.5px] font-bold">{user.name}</span>}
              {user.candidateCode && (
                <span className="block truncate text-[11px] font-semibold text-[#2554E8] dark:text-[#89AEFF]">
                  {t.blindId}: {user.candidateCode}
                </span>
              )}
            </span>
          </Link>
        )}
      </div>
    </aside>
  );
}
