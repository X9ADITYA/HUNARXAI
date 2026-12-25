import { BookOpen, Briefcase, Building2, ClipboardCheck, House, LogIn, Moon, Sun, UserRound } from 'lucide-react';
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

/** `current` is the address of the menu entry that is open. */
export function Sidebar({ current, t, darkMode, onToggleTheme, user }) {
  const theme = darkMode ? t.lightMode : t.darkMode;
  const ThemeIcon = darkMode ? Sun : Moon;
  return (
    <aside aria-label="Primary sidebar" className="fixed inset-y-0 left-0 z-30 flex w-[64px] flex-col border-r border-[#DDE5FA] bg-white md:w-[244px] dark:border-[#233159] dark:bg-[#111A33]">
      <Link to="/student" title="HunarX" className="flex h-[72px] shrink-0 items-center justify-center gap-3 border-b border-[#E5ECFC] px-2 md:justify-start md:px-5 dark:border-[#233159]">
        <SoftwareSymbol className="h-9 w-9 shrink-0" />
        <span className="hidden flex-col leading-none md:flex">
          <span className="font-display text-[18px] font-extrabold tracking-[-0.03em] text-[#1B2559] dark:text-white">Hunar<span className="text-[#2554E8] dark:text-[#7DA4FF]">X</span></span>
          <span className="mt-1 text-[10.5px] font-semibold text-[#F96432]">{t.brandTagline}</span>
        </span>
      </Link>

      <nav aria-label="Sidebar Navigation" className="flex-1 space-y-1 overflow-y-auto px-2 py-5 md:px-3.5">
        <p className="hidden px-3 pb-1.5 text-[11px] font-bold text-[#6B79A8] md:block dark:text-[#8495C7]">{t.menuTitle}</p>
        {ITEMS.map(({ to, label, Icon }) => (
          <Link key={to} to={to} title={t[label]} aria-label={t[label]} aria-current={current === to ? 'page' : undefined}
            className={`flex min-h-11 items-center justify-center gap-2.5 rounded-xl text-[13.5px] font-semibold transition-colors md:justify-start md:px-3 ${
              current === to ? 'bg-[#2554E8] text-white' : 'text-[#34406B] hover:bg-[#ECF1FF] dark:text-[#B9C5EB] dark:hover:bg-[#1D2B52]'}`}>
            <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            <span className="hidden truncate md:inline">{t[label]}</span>
          </Link>
        ))}
      </nav>

      <div className="shrink-0 space-y-2 border-t border-[#E5ECFC] p-2 md:p-3 dark:border-[#233159]">
        <button type="button" onClick={onToggleTheme} title={theme} aria-label={theme}
          className="flex min-h-11 w-full items-center justify-center gap-2.5 rounded-xl text-[12.5px] font-semibold text-[#475586] hover:bg-[#EEF3FF] md:justify-start md:px-3 dark:text-[#A8B7E3] dark:hover:bg-[#1C2A50]">
          <ThemeIcon className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="hidden md:inline">{theme}</span>
        </button>
        {user ? (
          <Link to="/student/profile" title={user.candidateCode ?? t.navProfile} className="flex min-h-11 items-center justify-center gap-2.5 rounded-xl border border-[#DCE4F9] bg-[#F4F7FF] p-2 md:justify-start dark:border-[#2A3C6E] dark:bg-[#192547]">
            <UserRound className="h-5 w-5 shrink-0 text-[#2554E8]" aria-hidden="true" />
            <span className="hidden min-w-0 md:block">
              {user.name && <span className="block truncate text-[12.5px] font-bold">{user.name}</span>}
              {user.candidateCode && <span className="block truncate text-[11px] font-semibold text-[#2554E8] dark:text-[#89AEFF]">{t.blindId}: {user.candidateCode}</span>}
            </span>
          </Link>
        ) : (
          <Link to="/login" title={t.signIn} aria-label={t.signIn} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#2554E8] text-sm font-bold text-white hover:bg-[#1B3FB8]">
            <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="hidden md:inline">{t.signIn}</span>
          </Link>
        )}
      </div>
    </aside>
  );
}
