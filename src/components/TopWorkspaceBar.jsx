import { Building2, Globe, GraduationCap, LogIn, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

const ROLES = [
  { to: '/student', label: 'roleStudent', Icon: GraduationCap },
  { to: '/employer', label: 'roleCompany', Icon: Building2 },
  { to: '/reviewer', label: 'roleReviewer', Icon: ShieldAlert },
];
const button = 'inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-[13px] font-bold';

export function TopWorkspaceBar({ t, onToggleLang, user, onSignOut }) {
  return (
    <header className="sticky top-0 z-20 border-b border-[#DDE5FA] bg-white/92 backdrop-blur-md dark:border-[#233159] dark:bg-[#111A33]/92">
      <div className="mx-auto flex min-h-[72px] max-w-[1380px] flex-wrap items-center justify-end gap-2 px-4 py-2 sm:px-8 lg:px-10">
        <nav aria-label="Account types" className="mr-auto flex items-center rounded-xl border border-[#DCE4FA] bg-[#F1F5FF] dark:border-[#2B3D70] dark:bg-[#1A2547]">
          {ROLES.map(({ to, label, Icon }, n) => (
            <Link key={to} to={to} aria-label={t[label]} aria-current={n === 0 ? 'true' : undefined}
              className={`${button} ${n === 0 ? 'bg-[#2554E8] text-white' : 'text-[#4A5786] hover:text-[#1B2559] dark:text-[#A4B3E0] dark:hover:text-white'}`}>
              <Icon className="h-4 w-4" aria-hidden="true" /><span className="hidden sm:inline">{t[label]}</span>
            </Link>
          ))}
        </nav>
        <button type="button" onClick={onToggleLang} aria-label="Toggle English and Hindi" className={`${button} border border-[#FCD3C2] bg-[#FFF3ED] text-[#C84316]`}>
          <Globe className="h-4 w-4" aria-hidden="true" />{t.switchLang}
        </button>
        {user ? (
          <button type="button" onClick={onSignOut} className={`${button} border border-[#C9D5F5] text-[#34406B] dark:text-[#C5D1F5]`}>
            <LogOut className="h-4 w-4" aria-hidden="true" />{t.signOut}
          </button>
        ) : (
          <Link to="/login" className={`${button} bg-[#2554E8] text-white hover:bg-[#1B3FB8]`}><LogIn className="h-4 w-4" aria-hidden="true" />{t.signIn}</Link>
        )}
        <Link to="/admin" className={`${button} bg-[#1B2559] text-white hover:bg-[#2554E8]`}><ShieldCheck className="h-4 w-4" aria-hidden="true" />Admin</Link>
      </div>
    </header>
  );
}
