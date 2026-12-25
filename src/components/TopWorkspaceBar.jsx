import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Building2,
  Globe,
  GraduationCap,
  LogIn,
  LogOut,
  Search,
  Settings,
  ShieldAlert,
  User,
  X,
} from 'lucide-react';
import { ASSETS } from '../data/platformData';
import { SafeImage } from './BrandMark';

const CATEGORIES = [
  { id: 'all', labelEn: 'All', labelHi: 'सभी' },
  { id: 'jobs', labelEn: 'Jobs', labelHi: 'नौकरियाँ' },
  { id: 'internships', labelEn: 'Internships', labelHi: 'इंटर्नशिप' },
  { id: 'competitions', labelEn: 'Challenges', labelHi: 'चैलेंज' },
  { id: 'samples', labelEn: 'Task Guides', labelHi: 'टास्क गाइड' },
  { id: 'tech', labelEn: 'Tech Briefs', labelHi: 'टेक नोट्स' },
];

export function TopWorkspaceBar({
  activeView,
  activeCategory,
  workspaceRole,
  onSwitchWorkspaceRole,
  lang,
  onToggleLang,
  t,
  onSelectCategory,
  onSelectView,
  searchQuery,
  onSearchChange,
  notifications,
  onMarkAllRead,
  onOpenNotification,
  isSignedIn,
  user,
  onOpenAuth,
  onSignOut,
}) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const searchInputRef = useRef(null);
  const notifRef = useRef(null);
  const accountRef = useRef(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const onKeyDown = (e) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setNotifOpen(false);
        setAccountOpen(false);
      }
    };
    const onClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target)) {
        setAccountOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  const roles = [
    { id: 'student', label: t.roleStudent, icon: GraduationCap, activeBg: 'bg-[#2554E8] text-white' },
    { id: 'company', label: t.roleCompany, icon: Building2, activeBg: 'bg-[#0EA874] text-white' },
    { id: 'reviewer', label: t.roleReviewer, icon: ShieldAlert, activeBg: 'bg-[#F96432] text-white' },
  ];

  return (
    <header className="sticky top-0 z-20 bg-white/92 dark:bg-[#111A33]/92 backdrop-blur-md border-b border-[#DDE5FA] dark:border-[#233159]">
      {/* Row 1: Category tabs (Unstop-style crisp ribbon) + Role Switcher + Hindi Toggle */}
      <div className="max-w-[1380px] mx-auto px-4 sm:px-8 lg:px-10 min-h-[54px] py-2 flex flex-wrap items-center justify-between gap-3 border-b border-[#ECF1FD] dark:border-[#202D52]">
        <nav
          aria-label="Opportunity Categories"
          className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto clean-scroll min-w-0"
        >
          {CATEGORIES.map((cat) => {
            const isSelected = activeView === 'explore' && activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                className={`px-3 py-1.5 rounded-full text-[12.5px] font-bold whitespace-nowrap shrink-0 transition-all ${
                  isSelected
                    ? 'bg-[#EEF3FF] text-[#2554E8] dark:bg-[#1E2E5E] dark:text-[#92B4FF]'
                    : 'text-[#5C6994] hover:text-[#1B2559] hover:bg-[#F4F7FF] dark:text-[#96A7DA] dark:hover:text-white dark:hover:bg-[#1A2648]'
                }`}
              >
                {lang === 'hi' ? cat.labelHi : cat.labelEn}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0 ml-auto">
          {/* Interactive Role Switcher for Demo (Student / Company / Reviewer) */}
          <div
            role="group"
            aria-label="Switch perspective"
            className="inline-flex items-center p-1 rounded-full bg-[#F1F5FF] dark:bg-[#1A2547] border border-[#DCE4FA] dark:border-[#2B3D70]"
          >
            {roles.map((r) => {
              const Icon = r.icon;
              const isActive = workspaceRole === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onSwitchWorkspaceRole(r.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[11.5px] font-bold transition-all whitespace-nowrap ${
                    isActive
                      ? `${r.activeBg} shadow-xs`
                      : 'text-[#4A5786] hover:text-[#1B2559] dark:text-[#A4B3E0] dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{r.label}</span>
                </button>
              );
            })}
          </div>

          {/* English / Hindi Language Toggle */}
          <button
            type="button"
            onClick={onToggleLang}
            aria-label="Toggle English and Hindi"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-[#FFF3ED] hover:bg-[#FFE5D9] text-[#D94618] border border-[#FCD3C2] dark:bg-[#3A211C] dark:border-[#5D332B] dark:text-[#FFA283] text-[12px] font-bold transition-colors whitespace-nowrap"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{t.switchLang}</span>
          </button>
        </div>
      </div>

      {/* Row 2: Energetic Search Bar + Alerts + Account */}
      <div className="max-w-[1380px] mx-auto px-4 sm:px-8 lg:px-10 py-3 flex items-center gap-3 sm:gap-4">
        <div className="relative flex-1 max-w-2xl group">
          <Search
            className="w-4 h-4 text-[#5C6994] group-focus-within:text-[#2554E8] dark:text-[#8FA0D4] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label="Search platform"
            className="w-full h-10 pl-10 pr-10 rounded-xl bg-[#F4F7FF] dark:bg-[#0D1429] border border-[#D8E1F8] dark:border-[#28396B] text-[13.5px] font-medium text-[#1B2559] dark:text-[#E8EDFF] placeholder:text-[#6B79A8] dark:placeholder:text-[#7587BD] focus:outline-none focus:bg-white dark:focus:bg-[#141E3A] focus:border-[#2554E8] focus:ring-3 focus:ring-[#2554E8]/12 transition-all"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-[#5C6994] hover:text-[#1B2559] dark:text-[#96A7DA] dark:hover:text-white"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <kbd className="hidden sm:inline-flex items-center justify-center absolute right-3 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-[#5C6994] dark:text-[#96A7DA] bg-white dark:bg-[#1A2547] border border-[#D8E1F8] dark:border-[#2B3D70] rounded">
              /
            </kbd>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 ml-auto">
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setNotifOpen((prev) => !prev);
                setAccountOpen(false);
              }}
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative h-10 w-10 rounded-xl border border-[#D8E1F8] dark:border-[#28396B] bg-white dark:bg-[#141E3A] flex items-center justify-center text-[#3D4B7A] dark:text-[#B5C2EA] hover:border-[#2554E8] hover:text-[#2554E8] transition-all"
            >
              <Bell className="w-[17px] h-[17px]" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#F96432] text-white text-[10px] font-bold flex items-center justify-center tabular-nums ring-2 ring-white dark:ring-[#111A33]">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-[320px] sm:w-[360px] rounded-2xl bg-white dark:bg-[#141E3A] border border-[#DDE5FA] dark:border-[#2A3B6D] shadow-xl overflow-hidden z-40">
                <div className="flex items-center justify-between px-4 py-3 border-b border-[#E5ECFC] dark:border-[#233159]">
                  <span className="text-sm font-bold text-[#1B2559] dark:text-white">
                    Notifications
                  </span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={onMarkAllRead}
                      className="text-xs font-bold text-[#2554E8] dark:text-[#89AEFF] hover:underline"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-[320px] overflow-y-auto clean-scroll divide-y divide-[#ECF1FD] dark:divide-[#233159]">
                  {notifications.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onOpenNotification(item);
                        setNotifOpen(false);
                      }}
                      className={`w-full text-left px-4 py-3 hover:bg-[#F4F7FF] dark:hover:bg-[#1B284C] transition-colors ${
                        !item.read ? 'bg-[#EEF3FF]/75 dark:bg-[#1A2952]' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[13px] font-bold text-[#1B2559] dark:text-white leading-snug">
                          {item.title}
                        </p>
                        <span className="text-[11px] font-medium text-[#5C6994] dark:text-[#96A7DA] whitespace-nowrap shrink-0 tabular-nums">
                          {item.time}
                        </span>
                      </div>
                      <p className="text-xs text-[#3D4B7A] dark:text-[#B5C2EA] mt-1 line-clamp-2">
                        {item.detail}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="relative" ref={accountRef}>
            {isSignedIn ? (
              <button
                type="button"
                onClick={() => {
                  setAccountOpen((prev) => !prev);
                  setNotifOpen(false);
                }}
                aria-label="Open account menu"
                className="h-10 pl-1.5 pr-2 sm:pr-3 rounded-xl border border-[#D8E1F8] dark:border-[#28396B] bg-white dark:bg-[#141E3A] flex items-center gap-2 hover:border-[#2554E8] transition-all whitespace-nowrap shrink-0"
              >
                <SafeImage
                  src={ASSETS.userAvatar}
                  alt={user.name}
                  className="w-7 h-7 rounded-lg object-cover"
                />
                <span className="hidden sm:inline text-[13px] font-bold text-[#1B2559] dark:text-white">
                  {user.name.split(' ')[0]}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="h-10 px-4 rounded-xl bg-[#2554E8] hover:bg-[#1B3FB8] text-white text-[13px] font-bold flex items-center gap-2 transition-all whitespace-nowrap shrink-0"
              >
                <LogIn className="w-4 h-4" />
                <span>Log in</span>
              </button>
            )}

            {isSignedIn && accountOpen && (
              <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-white dark:bg-[#141E3A] border border-[#DDE5FA] dark:border-[#2A3B6D] shadow-xl py-1.5 z-40">
                <div className="px-3.5 py-2.5 border-b border-[#E5ECFC] dark:border-[#233159]">
                  <p className="text-sm font-bold text-[#1B2559] dark:text-white truncate">
                    {user.name}
                  </p>
                  <p className="text-[11px] font-mono font-semibold text-[#2554E8] dark:text-[#89AEFF]">
                    Blind ID: {user.blindId} (Hidden)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSelectView('resume');
                    setAccountOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm font-medium text-[#34406B] dark:text-[#C5D1F5] hover:bg-[#F4F7FF] dark:hover:bg-[#1C2A50]"
                >
                  <User className="w-4 h-4 text-[#2554E8]" />
                  <span>Private Profile</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSelectView('settings');
                    setAccountOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm font-medium text-[#34406B] dark:text-[#C5D1F5] hover:bg-[#F4F7FF] dark:hover:bg-[#1C2A50]"
                >
                  <Settings className="w-4 h-4 text-[#2554E8]" />
                  <span>Settings</span>
                </button>
                <div className="my-1 border-t border-[#E5ECFC] dark:border-[#233159]" />
                <button
                  type="button"
                  onClick={() => {
                    onSignOut();
                    setAccountOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm font-semibold text-[#D94618] dark:text-[#FF9572] hover:bg-[#FFF3ED] dark:hover:bg-[#3A211C]"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
