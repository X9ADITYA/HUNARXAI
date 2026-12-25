import {
  Bookmark,
  BookOpen,
  Briefcase,
  Building2,
  ClipboardCheck,
  Code2,
  Compass,
  FileCheck2,
  LayoutDashboard,
  LogIn,
  MessageSquare,
  Moon,
  Scale,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Users,
  Video,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ASSETS } from '../data/platformData';
import { SafeImage, SoftwareSymbol } from './BrandMark';

export function Sidebar({
  activeView,
  onSelectView,
  workspaceRole,
  t,
  darkMode,
  onToggleTheme,
  user,
  isSignedIn,
  onOpenAuth,
  savedCount,
  applicationCount,
  unreadMessages,
  pendingFlagsCount,
}) {
  const studentPrimary = [
    { id: 'explore', label: t.navExplore, icon: Compass },
    { id: 'entry-test', label: t.navEntryTest, icon: ClipboardCheck, badge: '25m', badgeTone: 'coral' },
    { id: 'final-lab', label: t.navFinalLab, icon: Code2, badge: 'Lab', badgeTone: 'cobalt' },
    { id: 'learning', label: t.navLearning, icon: BookOpen, badge: 'Free', badgeTone: 'emerald' },
    { id: 'applications', label: t.navApplications, icon: Briefcase, count: applicationCount },
    { id: 'saved', label: t.navSaved, icon: Bookmark, count: savedCount },
  ];

  const studentAccount = [
    { id: 'dashboard', label: t.navDashboard, icon: LayoutDashboard },
    { id: 'resume', label: t.navProfile, icon: ShieldCheck },
    { id: 'messages', label: t.navMessages, icon: MessageSquare, count: unreadMessages },
    { id: 'settings', label: t.navSettings, icon: Settings },
  ];

  const companyPrimary = [
    { id: 'company-board', label: t.navCompanyBoard, icon: Scale, badge: 'Demo', badgeTone: 'cobalt' },
    { id: 'company-config', label: t.navRoleConfig, icon: Building2 },
    { id: 'explore', label: t.navExplore, icon: Compass },
    { id: 'final-lab', label: t.navFinalLab, icon: Code2 },
  ];

  const reviewerPrimary = [
    { id: 'reviewer-queue', label: t.navReviewerQueue, icon: ShieldAlert, count: pendingFlagsCount, badgeTone: 'coral' },
    { id: 'company-board', label: t.navCompanyBoard, icon: FileCheck2 },
    { id: 'learning', label: t.navLearning, icon: BookOpen },
  ];

  const renderGroup = (title, items) => (
    <div className="space-y-1">
      <p className="hidden md:block px-3 pb-1.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[#6B79A8] dark:text-[#8495C7]">
        {title}
      </p>
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeView === item.id;
        const badgeStyle =
          item.badgeTone === 'coral'
            ? 'bg-[#FFF0EB] text-[#D94618] dark:bg-[#3B1F1B] dark:text-[#FF9572]'
            : item.badgeTone === 'emerald'
              ? 'bg-[#E6F9F1] text-[#0A7D56] dark:bg-[#103028] dark:text-[#4CE0AC]'
              : 'bg-[#EBF1FF] text-[#2554E8] dark:bg-[#1E2E5E] dark:text-[#89AEFF]';

        return (
          <button
            key={item.id}
            type="button"
            title={item.label}
            aria-label={item.label}
            onClick={() => onSelectView(item.id)}
            className={`group relative w-full flex items-center justify-center md:justify-between gap-2 px-0 md:px-3 py-2.5 md:py-2.5 rounded-xl text-[13.5px] font-semibold transition-all duration-150 whitespace-nowrap ${
              active
                ? 'bg-[#2554E8] text-white shadow-[0_6px_16px_-4px_rgba(37,84,232,0.45)]'
                : 'text-[#34406B] hover:bg-[#ECF1FF] hover:text-[#1B2559] dark:text-[#B9C5EB] dark:hover:bg-[#1D2B52] dark:hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Icon
                className={`w-[18px] h-[18px] md:w-[17px] md:h-[17px] shrink-0 transition-colors ${
                  active
                    ? 'text-white'
                    : 'text-[#5C6994] group-hover:text-[#2554E8] dark:text-[#8FA0D4] dark:group-hover:text-[#89AEFF]'
                }`}
              />
              <span className="hidden md:inline truncate">{item.label}</span>
            </span>

            {item.badge && (
              <span
                className={`hidden md:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide shrink-0 ${
                  active ? 'bg-white/20 text-white' : badgeStyle
                }`}
              >
                {item.badge}
              </span>
            )}

            {!item.badge && typeof item.count === 'number' && item.count > 0 && (
              <>
                <span
                  className={`hidden md:inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-mono font-bold tabular-nums shrink-0 ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-[#EEF2FF] text-[#2554E8] dark:bg-[#1F2F5C] dark:text-[#9CB9FF]'
                  }`}
                >
                  {item.count}
                </span>
                <span className="md:hidden absolute top-1.5 right-1.5 min-w-[15px] h-[15px] px-0.5 rounded-full bg-[#F96432] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                  {item.count}
                </span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <aside
      aria-label="Primary sidebar"
      className="fixed inset-y-0 left-0 w-[64px] md:w-[244px] z-30 flex flex-col bg-white dark:bg-[#111A33] border-r border-[#DDE5FA] dark:border-[#233159] transition-[width] duration-200"
    >
      <div className="flex items-center justify-center md:justify-start px-2 md:px-5 h-[72px] border-b border-[#E5ECFC] dark:border-[#233159] shrink-0">
        <button
          type="button"
          onClick={() =>
            onSelectView(
              workspaceRole === 'company'
                ? 'company-board'
                : workspaceRole === 'reviewer'
                  ? 'reviewer-queue'
                  : 'explore'
            )
          }
          title="HunarX — कौशल से पहचान"
          className="flex items-center gap-3 text-left whitespace-nowrap shrink-0 group"
        >
          <span className="transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3">
            <SoftwareSymbol className="w-9 h-9 shrink-0 shadow-[0_6px_14px_-4px_rgba(37,84,232,0.5)] rounded-[11px]" />
          </span>
          <div className="hidden md:flex flex-col leading-none">
            <span className="font-display text-[18px] font-extrabold tracking-[-0.03em] text-[#1B2559] dark:text-white">
              Hunar<span className="text-[#2554E8] dark:text-[#7DA4FF]">X</span>
            </span>
            <span className="text-[10.5px] font-semibold text-[#F96432] mt-1 tracking-[0.01em]">
              {t.brandTagline}
            </span>
          </div>
        </button>
      </div>

      <nav
        aria-label="Sidebar Navigation"
        className="flex-1 overflow-y-auto clean-scroll px-2 md:px-3.5 py-5 space-y-6"
      >
        {workspaceRole === 'student' && (
          <>
            {renderGroup(t.workspaceLabel, studentPrimary)}
            <Link
              to="/student/live-test"
              title="Live code test"
              className="flex items-center justify-center md:justify-start gap-2 px-0 md:px-3 py-2.5 rounded-xl text-[13.5px] font-bold text-white bg-[#2554E8] hover:bg-[#1B3FB8] whitespace-nowrap"
            >
              <Video className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">Live code test</span>
            </Link>
            <Link
              to="/student/jobs"
              title="Jobs and tests"
              className="flex items-center justify-center md:justify-start gap-2 px-0 md:px-3 py-2.5 rounded-xl text-[13.5px] font-semibold text-[#2554E8] dark:text-[#89AEFF] whitespace-nowrap"
            >
              <Briefcase className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">Jobs and tests</span>
            </Link>
            <Link
              to="/student/peer"
              title="Peer teaching test"
              className="flex items-center justify-center md:justify-start gap-2 px-0 md:px-3 py-2.5 rounded-xl text-[13.5px] font-semibold text-[#2554E8] dark:text-[#89AEFF] whitespace-nowrap"
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">Peer teaching test</span>
            </Link>
            <div className="border-t border-[#E8EEFC] dark:border-[#233159] pt-5">
              {renderGroup('My Blind ID · C-104', studentAccount)}
            </div>
          </>
        )}

        {workspaceRole === 'company' && (
          <>
            <Link to="/employer" className="flex items-center justify-center md:justify-start gap-2 px-0 md:px-3 py-2.5 rounded-xl text-[13.5px] font-bold text-[#2554E8] dark:text-[#89AEFF]">
              <Briefcase className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">Post jobs and hire</span>
            </Link>
            {renderGroup(t.companyLabel, companyPrimary)}
            <div className="hidden md:block p-3.5 rounded-xl bg-[#EEF3FF] dark:bg-[#19274D] border border-[#D4E0FA] dark:border-[#2B407A] space-y-1.5">
              <p className="text-xs font-bold text-[#1B3FB8] dark:text-[#9AB7FF]">
                Identity Shield Active
              </p>
              <p className="text-[11.5px] text-[#3B4B80] dark:text-[#BAC8EE] leading-relaxed">
                Names, colleges, CGPA, and GitHub links stay hidden until a candidate accepts your interview call.
              </p>
            </div>
          </>
        )}

        {workspaceRole === 'reviewer' && (
          <>
            <Link to="/reviewer" className="flex items-center justify-center md:justify-start gap-2 px-0 md:px-3 py-2.5 rounded-xl text-[13.5px] font-bold text-[#2554E8] dark:text-[#89AEFF]">
              <Briefcase className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">Flagged tests</span>
            </Link>
            {renderGroup(t.reviewerLabel, reviewerPrimary)}
            <div className="hidden md:block p-3.5 rounded-xl bg-[#FFF3ED] dark:bg-[#36201D] border border-[#FBD3C3] dark:border-[#5D332B] space-y-1.5">
              <p className="text-xs font-bold text-[#C84316] dark:text-[#FFA283]">
                Human-First Policy
              </p>
              <p className="text-[11.5px] text-[#7A341C] dark:text-[#F4C4B4] leading-relaxed">
                No student is auto-rejected for cheating flags or borderline (13–14) scores.
              </p>
            </div>
          </>
        )}
      </nav>

      <div className="border-t border-[#E5ECFC] dark:border-[#233159] p-2 md:p-3 space-y-2 shrink-0">
        <button
          type="button"
          onClick={onToggleTheme}
          title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          className="w-full flex items-center justify-center md:justify-between px-0 md:px-3 py-2 rounded-xl text-[12.5px] font-semibold text-[#475586] hover:bg-[#EEF3FF] hover:text-[#1B2559] dark:text-[#A8B7E3] dark:hover:bg-[#1C2A50] dark:hover:text-white transition-colors"
        >
          <span className="flex items-center gap-2.5">
            {darkMode ? (
              <Sun className="w-4 h-4 shrink-0 text-[#F59E0B]" />
            ) : (
              <Moon className="w-4 h-4 shrink-0 text-[#2554E8]" />
            )}
            <span className="hidden md:inline">
              {darkMode ? 'Light mode' : 'Dark mode'}
            </span>
          </span>
        </button>

        {isSignedIn ? (
          <button
            type="button"
            onClick={() => onSelectView(workspaceRole === 'student' ? 'resume' : 'settings')}
            title={`${user.name} — ID ${user.blindId}`}
            className="w-full flex items-center justify-center md:justify-start gap-2.5 p-1.5 md:p-2 rounded-xl bg-[#F4F7FF] dark:bg-[#192547] border border-[#DCE4F9] dark:border-[#2A3C6E] hover:border-[#2554E8]/50 transition-all text-left"
          >
            <SafeImage
              src={ASSETS.userAvatar}
              alt={user.name}
              className="w-8 h-8 md:w-9 md:h-9 rounded-full object-cover shrink-0 ring-2 ring-[#2554E8]/25"
            />
            <div className="hidden md:block min-w-0 flex-1">
              <p className="text-[12.5px] font-bold text-[#1B2559] dark:text-white truncate">
                {user.name}
              </p>
              <p className="text-[11px] font-mono font-semibold text-[#2554E8] dark:text-[#89AEFF] truncate">
                ID {user.blindId} · Hidden
              </p>
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-2 md:px-4 rounded-xl bg-[#2554E8] hover:bg-[#1B3FB8] text-white text-sm font-bold transition-colors"
          >
            <LogIn className="w-4 h-4 shrink-0" />
            <span className="hidden md:inline">Sign in</span>
          </button>
        )}
      </div>
    </aside>
  );
}
