import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Briefcase,
  Check,
  ChevronRight,
  ClipboardCheck,
  EyeOff,
  Lock,
  ShieldCheck,
  Trophy,
  Wifi,
} from 'lucide-react';
import { ASSETS } from '../data/platformData';
import { localizeOpportunity } from '../data/translations';
import { CompanyMonogram, SafeImage } from './BrandMark';

function splitShortDate(dateStr) {
  const parts = dateStr.replace(',', '').split(' ');
  return { month: (parts[0] ?? '').toUpperCase(), day: parts[1] ?? '' };
}

const HIRING_PARTNERS = [
  'The Painsparc Company',
  'Kaveri Pay',
  'ShikshaFlow Labs',
  'VayuFreight',
  'Swar Health',
  'Nirmaan Cloud',
];

export function ExploreFeed({
  events,
  offers,
  opportunities,
  competitions,
  briefs,
  applications,
  t,
  lang,
  searchQuery,
  savedIds,
  appliedIds,
  rsvpEventIds,
  onToggleSave,
  onToggleRsvp,
  onOpenOpportunity,
  onOpenEvent,
  onOpenOffer,
  onOpenBrief,
  onSelectCategory,
  onSelectView,
  onFilterByCompany,
  onClearSearch,
}) {
  const [feedTab, setFeedTab] = useState('all');
  const [workFilter, setWorkFilter] = useState('All');

  const q = searchQuery.trim().toLowerCase();

  const filteredEvents = useMemo(() => {
    if (!q) return events;
    return events.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.host.toLowerCase().includes(q) ||
        e.location.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q)
    );
  }, [events, q]);

  const filteredOffers = useMemo(() => {
    if (!q) return offers;
    return offers.filter(
      (o) =>
        o.company.toLowerCase().includes(q) ||
        o.programTitle.toLowerCase().includes(q) ||
        o.headlineOffer.toLowerCase().includes(q) ||
        o.location.toLowerCase().includes(q)
    );
  }, [offers, q]);

  const filteredJobs = useMemo(() => {
    return opportunities.filter((opp) => {
      if (feedTab !== 'all' && opp.feedBucket !== feedTab) return false;
      if (workFilter !== 'All' && opp.workMode !== workFilter) return false;
      if (!q) return true;
      return (
        opp.title.toLowerCase().includes(q) ||
        opp.company.toLowerCase().includes(q) ||
        opp.location.toLowerCase().includes(q) ||
        opp.domain.toLowerCase().includes(q) ||
        opp.kind.toLowerCase().includes(q)
      );
    });
  }, [opportunities, feedTab, workFilter, q]);

  const recommendedList = filteredJobs.filter((o) => o.feedBucket === 'recommended');
  const ongoingList = filteredJobs.filter((o) => o.feedBucket === 'ongoing');
  const interviewCalls = applications.filter((a) => a.status === 'Interview Call').length;

  const scrollToJobs = () => {
    document.getElementById('jobs-feed-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  const journeySteps = [
    { num: '1', title: t.step1, sub: t.step1Sub, color: 'bg-[#EEF3FF] text-[#2554E8] dark:bg-[#1E2E5E] dark:text-[#92B4FF]' },
    { num: '2', title: t.step2, sub: t.step2Sub, color: 'bg-[#FFF3ED] text-[#D94618] dark:bg-[#3A211C] dark:text-[#FFA283]' },
    { num: '3', title: t.step3, sub: t.step3Sub, color: 'bg-[#F5F1FF] text-[#6D28D9] dark:bg-[#2B1F4E] dark:text-[#C4B5FD]' },
    { num: '4', title: t.step4, sub: t.step4Sub, color: 'bg-[#FEF8E8] text-[#B45309] dark:bg-[#392B12] dark:text-[#FCD34D]' },
    { num: '5', title: t.step5, sub: t.step5Sub, color: 'bg-[#E6F9F1] text-[#0A7D56] dark:bg-[#103028] dark:text-[#4CE0AC]' },
  ];

  const quickPortals = [
    {
      action: () => onSelectView('tests'),
      title: lang === 'hi' ? 'स्किल टेस्ट' : 'Skill tests',
      subtitle: lang === 'hi' ? 'लाइव कोड टेस्ट और ग्रुप डिस्कशन' : 'Live code tests and a group discussion',
      metric: lang === 'hi' ? 'पास करके बैज पाएँ' : 'Pass one, earn a badge',
      icon: ClipboardCheck,
      tileBg: 'bg-[#FFF3ED] dark:bg-[#2E1E1B]',
      iconBg: 'bg-[#F96432] text-white',
      metricColor: 'text-[#C84316] dark:text-[#FFA283]',
    },
    {
      action: () => onSelectView('jobs'),
      title: lang === 'hi' ? 'बैज वाली नौकरियाँ' : 'Jobs by badge',
      subtitle: lang === 'hi' ? 'हर नौकरी बताती है कि कौन से टेस्ट बाकी हैं' : 'Each job lists the tests you still need',
      metric: lang === 'hi' ? 'टेस्ट दें, फिर आवेदन करें' : 'Take them in order, then apply',
      icon: Briefcase,
      tileBg: 'bg-[#EEF3FF] dark:bg-[#18264C]',
      iconBg: 'bg-[#2554E8] text-white',
      metricColor: 'text-[#1B3FB8] dark:text-[#92B4FF]',
    },
    {
      action: () => onSelectView('learning'),
      title: lang === 'hi' ? 'मुफ़्त सीखें' : 'Learn Free',
      subtitle: lang === 'hi' ? 'कम डेटा: PDF और टेक्स्ट पहले' : 'PDF notes first for slow networks',
      metric: '5 free modules · 0 mark bias',
      icon: BookOpen,
      tileBg: 'bg-[#E6F9F1] dark:bg-[#112C27]',
      iconBg: 'bg-[#0EA874] text-white',
      metricColor: 'text-[#0A7D56] dark:text-[#4CE0AC]',
    },
    {
      action: () => onSelectCategory('competitions'),
      title: lang === 'hi' ? 'ब्लाइंड चैलेंज' : 'Blind Challenges',
      subtitle: lang === 'hi' ? 'हुनर दिखाएं, इनाम व इंटरव्यू जीतें' : 'Skill sprints with cash prizes & PPOs',
      metric: `${competitions.length} live · ₹1.5L pool`,
      icon: Trophy,
      tileBg: 'bg-[#FEF8E8] dark:bg-[#312614]',
      iconBg: 'bg-[#F59E0B] text-white',
      metricColor: 'text-[#B45309] dark:text-[#FCD34D]',
    },
  ];

  const renderOpportunityRow = (opp) => {
    const isSaved = savedIds.includes(opp.id);
    const isApplied = appliedIds.includes(opp.id);
    const text = localizeOpportunity(opp, lang);

    return (
      <article
        key={opp.id}
        className="group px-5 py-5 sm:px-7 sm:py-6 hover:bg-[#F4F7FF]/80 dark:hover:bg-[#192445] transition-colors flex flex-col md:flex-row md:items-center justify-between gap-5"
      >
        <div className="flex items-start gap-4 min-w-0 flex-1">
          <div className="pt-0.5">
            <CompanyMonogram code={opp.companyCode} accent={opp.companyAccent} size="lg" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-bold text-[#2E3C73] dark:text-[#C5D1F5]">
                {opp.company}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[#E6F9F1] text-[#0A7D56] dark:bg-[#103028] dark:text-[#4CE0AC]">
                <EyeOff className="w-3 h-3" />
                {t.blindIdLabel}
              </span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                  opp.entryTestEnabled
                    ? 'bg-[#FFF3ED] text-[#D94618] dark:bg-[#3A211C] dark:text-[#FFA283]'
                    : 'bg-[#EEF3FF] text-[#2554E8] dark:bg-[#1E2E5E] dark:text-[#92B4FF]'
                }`}
              >
                {opp.entryTestEnabled ? t.entryTestOnLabel : t.entryTestOffLabel}
              </span>
              <span className="text-[#5C6994] dark:text-[#8FA0D4]">{text.posted}</span>
            </div>

            <button
              type="button"
              onClick={() => onOpenOpportunity(opp)}
              className="text-left block w-full mt-1.5"
            >
              <h3 className="font-display text-[17.5px] font-extrabold tracking-[-0.02em] text-[#1B2559] dark:text-white group-hover:text-[#2554E8] dark:group-hover:text-[#89AEFF] transition-colors leading-snug">
                {text.title}
              </h3>
            </button>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] font-medium text-[#475586] dark:text-[#A9B8E5] mt-2 tabular-nums">
              <span>{text.location}</span>
              <span aria-hidden="true">·</span>
              <span>{text.workMode}</span>
              <span aria-hidden="true">·</span>
              <span>{text.duration ?? text.experience}</span>
              <span aria-hidden="true">·</span>
              <span>{opp.stagesCount} {t.stagesLabel}</span>
            </div>

            {opp.matchReason && (
              <p className="text-[12.5px] font-bold text-[#2554E8] dark:text-[#89AEFF] mt-2">
                {text.matchReason}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between md:justify-end gap-5 md:shrink-0 pt-3 md:pt-0 border-t md:border-t-0 border-[#E5ECFC] dark:border-[#233159]">
          <div className="text-left md:text-right tabular-nums">
            <p className="font-mono text-[15px] font-bold text-[#1B2559] dark:text-white whitespace-nowrap">
              {opp.salary}
            </p>
            <p className="text-xs font-medium text-[#5C6994] dark:text-[#8FA0D4] whitespace-nowrap mt-0.5">
              {t.dueLabel} {lang === 'hi' ? text.deadline?.replace(', 2027', '') : opp.deadline.replace(', 2027', '')}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onToggleSave(opp.id)}
              aria-label={isSaved ? t.removeSavedRoleLabel : t.saveRoleLabel}
              className={`h-10 w-10 rounded-xl border flex items-center justify-center transition-all shrink-0 ${
                isSaved
                  ? 'border-[#2554E8] bg-[#EEF3FF] text-[#2554E8] dark:bg-[#1E2E5E] dark:text-[#92B4FF]'
                  : 'border-[#D8E1F8] dark:border-[#2B3D70] text-[#5C6994] hover:text-[#2554E8] hover:border-[#2554E8] dark:text-[#96A7DA]'
              }`}
            >
              <Bookmark className="w-4 h-4" fill={isSaved ? 'currentColor' : 'none'} />
            </button>
            <button
              type="button"
              onClick={() => onOpenOpportunity(opp)}
              className={`h-10 px-5 rounded-xl text-[13.5px] font-bold transition-all whitespace-nowrap flex items-center justify-center gap-1.5 ${
                isApplied
                  ? 'bg-[#E6F9F1] text-[#0A7D56] border border-[#9FE8CC] dark:bg-[#103028] dark:text-[#4CE0AC] dark:border-[#1E6350]'
                  : 'bg-[#2554E8] hover:bg-[#F96432] text-white shadow-[0_4px_12px_-3px_rgba(37,84,232,0.45)]'
              }`}
            >
              {isApplied ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>{t.appliedLabel}</span>
                </>
              ) : (
                <span>{opp.entryTestEnabled ? t.testAndApplyLabel : t.viewAndApplyLabel}</span>
              )}
            </button>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-12 pb-20">
      {/* Energetic Hero Section */}
      <section aria-label="Featured Proof Over Pedigree hub" className="space-y-5">
        <div className="relative overflow-hidden rounded-[26px] bg-[#1B3FB8] min-h-[320px] sm:min-h-[360px] flex flex-col justify-center shadow-[0_20px_44px_-18px_rgba(37,84,232,0.45)]">
          <SafeImage
            src={ASSETS.heroBanner}
            alt="Energetic young developers collaborating on Proof Over Pedigree frontend tasks"
            className="absolute inset-0 w-full h-full object-cover object-right"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#17339C]/96 via-[#1F42C4]/80 to-transparent"
            aria-hidden="true"
          />
          <div className="relative z-10 px-6 py-10 sm:px-12 sm:py-12 max-w-[620px]">
            <p className="inline-flex items-center gap-2 text-xs sm:text-[13px] font-bold tracking-[0.02em] text-[#FDE047] mb-3">
              <ShieldCheck className="w-4 h-4" />
              <span>{t.heroKicker}</span>
            </p>
            <h1 className="font-display text-3xl sm:text-[42px] font-extrabold tracking-[-0.03em] text-white leading-[1.12] text-balance">
              {t.heroTitle}
            </h1>
            <p className="mt-4 text-sm sm:text-[15.5px] text-[#E6EEFF] leading-relaxed max-w-xl font-medium">
              {t.heroSubtitle}
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={scrollToJobs}
                className="h-12 px-6 rounded-xl bg-[#F96432] hover:bg-[#EA5422] text-white text-sm font-extrabold transition-all inline-flex items-center gap-2 whitespace-nowrap shadow-[0_8px_20px_-4px_rgba(249,100,50,0.6)] hover:-translate-y-0.5"
              >
                <span>{t.heroCtaPrimary}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onSelectView('tests')}
                className="h-12 px-5 rounded-xl bg-white/14 hover:bg-white/22 backdrop-blur-sm border border-white/30 text-white text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap transition-all"
              >
                <ClipboardCheck className="w-4 h-4 text-[#FDE047]" />
                <span>{t.heroCtaSecondary}</span>
              </button>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] font-semibold text-[#D6E3FF]">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#FDE047]" />
                Identity hidden until accept
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Wifi className="w-3.5 h-3.5 text-[#6EE7B7]" />
                {t.slowNetBadge}
              </span>
            </div>
          </div>
        </div>

        {/* One-line PDF Journey Strip */}
        <div className="card-energetic rounded-2xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
            <h2 className="font-display text-[13.5px] font-extrabold text-[#1B2559] dark:text-white">
              {t.journeyTitle}
            </h2>
            <span className="text-[11.5px] font-bold text-[#0A7D56] dark:text-[#4CE0AC]">
              {t.noAutoReject}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {journeySteps.map((st) => (
              <div
                key={st.num}
                className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#F8FAFF] dark:bg-[#192547] border border-[#E6EDFC] dark:border-[#263868]"
              >
                <span className={`w-7 h-7 rounded-lg flex items-center justify-center font-display font-extrabold text-xs shrink-0 ${st.color}`}>
                  {st.num}
                </span>
                <div className="min-w-0 leading-tight">
                  <p className="text-[12px] font-extrabold text-[#1B2559] dark:text-white">
                    {st.title}
                  </p>
                  <p className="text-[10.5px] font-medium text-[#5C6994] dark:text-[#96A7DA] mt-0.5">
                    {st.sub}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 4 Unstop-Inspired Energetic Portal Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
          {quickPortals.map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.title}
                type="button"
                onClick={tile.action}
                className={`group text-left p-5 rounded-2xl border border-[#DCE4FA] dark:border-[#263868] ${tile.tileBg} hover:-translate-y-1 hover:shadow-[0_14px_26px_-14px_rgba(37,84,232,0.28)] transition-all duration-200 flex flex-col justify-between gap-4`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${tile.iconBg}`}>
                    <Icon className="w-5 h-5" />
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-[#5C6994] group-hover:text-[#1B2559] dark:group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                </div>
                <div>
                  <h2 className="font-display text-[17.5px] font-extrabold tracking-[-0.02em] text-[#1B2559] dark:text-white">
                    {tile.title}
                  </h2>
                  <p className="text-[12.5px] font-medium text-[#3E4B7C] dark:text-[#B8C6EE] mt-1 leading-snug">
                    {tile.subtitle}
                  </p>
                  <p className={`text-[11.5px] font-mono font-bold mt-3 tabular-nums ${tile.metricColor}`}>
                    {tile.metric}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Hiring Partners Ribbon */}
        <div className="py-3.5 px-5 rounded-xl bg-white dark:bg-[#141E3A] border border-[#DDE5FA] dark:border-[#24325B] flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#5C6994] dark:text-[#8FA0D4] whitespace-nowrap">
            Blind-hiring partners
          </span>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            {HIRING_PARTNERS.map((partner) => (
              <button
                key={partner}
                type="button"
                onClick={() => {
                  onFilterByCompany(partner);
                  scrollToJobs();
                }}
                className="font-display text-[13.5px] font-extrabold text-[#34406B] hover:text-[#2554E8] dark:text-[#BAC8EE] dark:hover:text-[#89AEFF] transition-colors whitespace-nowrap"
              >
                {partner}
              </button>
            ))}
          </div>
        </div>
      </section>

      {q && (
        <div className="flex items-center justify-between gap-4 px-5 py-4 rounded-xl bg-white dark:bg-[#141E3A] border border-[#DDE5FA] dark:border-[#24325B] text-sm">
          <p className="text-[#3E4B7C] dark:text-[#B8C6EE]">
            Results for{' '}
            <span className="font-extrabold text-[#1B2559] dark:text-white">&ldquo;{searchQuery}&rdquo;</span>{' '}
            <span className="text-[#5C6994] tabular-nums">
              ({filteredEvents.length} events · {filteredOffers.length} offers · {filteredJobs.length} roles)
            </span>
          </p>
          <button
            type="button"
            onClick={onClearSearch}
            className="text-xs font-bold text-[#F96432] hover:underline whitespace-nowrap"
          >
            Reset search
          </button>
        </div>
      )}

      {/* Jobs Feed Section */}
      <section id="jobs-feed-section" aria-labelledby="jobs-feed-heading" className="space-y-5 scroll-mt-36">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 id="jobs-feed-heading" className="font-display text-2xl font-extrabold tracking-[-0.025em] text-[#1B2559] dark:text-white">
              Frontend roles · Proof-of-work first
            </h2>
            <p className="text-[14.5px] font-medium text-[#475586] dark:text-[#A8B7E3] mt-1">
              {t.privacyNote}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center p-1 rounded-xl bg-[#E8EEFC] dark:bg-[#1A2547]">
              {[
                { id: 'all', label: 'All feeds' },
                { id: 'recommended', label: 'Recommended' },
                { id: 'ongoing', label: 'Ongoing' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFeedTab(tab.id)}
                  className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all whitespace-nowrap ${
                    feedTab === tab.id
                      ? 'bg-white text-[#2554E8] shadow-xs dark:bg-[#2554E8] dark:text-white'
                      : 'text-[#475586] hover:text-[#1B2559] dark:text-[#A4B3E0] dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              value={workFilter}
              onChange={(e) => setWorkFilter(e.target.value)}
              aria-label="Filter by work mode"
              className="h-9 px-3.5 rounded-xl bg-white dark:bg-[#141E3A] border border-[#D8E1F8] dark:border-[#2B3D70] text-xs font-bold text-[#1B2559] dark:text-white focus:outline-none focus:border-[#2554E8]"
            >
              <option value="All">All modes</option>
              <option value="Remote">Remote</option>
              <option value="Hybrid">Hybrid</option>
            </select>
          </div>
        </div>

        {/* Vibrant Mini Stat Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onSelectView('applications')}
            className="px-5 py-4 rounded-2xl bg-white dark:bg-[#141E3A] border border-[#DDE5FA] dark:border-[#24325B] hover:border-[#2554E8] transition-all flex items-center justify-between"
          >
            <span className="text-sm font-bold text-[#475586] dark:text-[#A8B7E3]">Your applications</span>
            <span className="font-display text-2xl font-extrabold text-[#1B2559] dark:text-white tabular-nums">
              {applications.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onSelectView('applications')}
            className="px-5 py-4 rounded-2xl bg-[#FFF3ED] dark:bg-[#2F1E1A] border border-[#FBD3C3] dark:border-[#5D332B] hover:border-[#F96432] transition-all flex items-center justify-between"
          >
            <span className="text-sm font-bold text-[#B83A10] dark:text-[#FFA283]">Interview calls (ID: C-104)</span>
            <span className="font-display text-2xl font-extrabold text-[#F96432] tabular-nums">
              {interviewCalls}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onSelectView('resume')}
            className="px-5 py-4 rounded-2xl bg-[#E6F9F1] dark:bg-[#102E26] border border-[#B2ECD4] dark:border-[#1E6350] hover:border-[#0EA874] transition-all flex items-center justify-between"
          >
            <span className="text-sm font-bold text-[#0A7D56] dark:text-[#4CE0AC]">Resume points (post-test)</span>
            <span className="font-display text-2xl font-extrabold text-[#0EA874] tabular-nums">
              18/20
            </span>
          </button>
        </div>

        {filteredJobs.length === 0 ? (
          <div className="p-14 rounded-2xl bg-white dark:bg-[#141E3A] border border-[#DDE5FA] dark:border-[#24325B] text-center space-y-3">
            <p className="text-base font-extrabold text-[#1B2559] dark:text-white">
              No roles match these filters
            </p>
            <button
              type="button"
              onClick={() => {
                setFeedTab('all');
                setWorkFilter('All');
                onClearSearch();
              }}
              className="px-4 py-2 rounded-xl bg-[#EEF3FF] text-xs font-bold text-[#2554E8] hover:bg-[#DCE7FF]"
            >
              Reset filters
            </button>
          </div>
        ) : feedTab === 'all' ? (
          <div className="space-y-6">
            {recommendedList.length > 0 && (
              <div className="rounded-2xl bg-white dark:bg-[#141E3A] border border-[#DDE5FA] dark:border-[#24325B] shadow-sm overflow-hidden">
                <div className="px-6 py-3.5 sm:px-7 border-b border-[#E5ECFC] dark:border-[#233159] bg-[#F5F8FF] dark:bg-[#172344] flex items-center justify-between">
                  <h3 className="font-display text-sm font-extrabold text-[#1B2559] dark:text-white">
                    Recommended blind roles
                  </h3>
                  <span className="text-xs font-mono font-bold text-[#2554E8] dark:text-[#89AEFF] tabular-nums">
                    {recommendedList.length} roles
                  </span>
                </div>
                <div className="divide-y divide-[#ECF1FD] dark:divide-[#233159]">
                  {recommendedList.map(renderOpportunityRow)}
                </div>
              </div>
            )}

            {ongoingList.length > 0 && (
              <div className="rounded-2xl bg-white dark:bg-[#141E3A] border border-[#DDE5FA] dark:border-[#24325B] shadow-sm overflow-hidden">
                <div className="px-6 py-3.5 sm:px-7 border-b border-[#E5ECFC] dark:border-[#233159] bg-[#F5F8FF] dark:bg-[#172344] flex items-center justify-between">
                  <h3 className="font-display text-sm font-extrabold text-[#1B2559] dark:text-white">
                    Ongoing hiring feed
                  </h3>
                  <span className="text-xs font-mono font-bold text-[#5C6994] dark:text-[#8FA0D4] tabular-nums">
                    {ongoingList.length} roles
                  </span>
                </div>
                <div className="divide-y divide-[#ECF1FD] dark:divide-[#233159]">
                  {ongoingList.map(renderOpportunityRow)}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-2xl bg-white dark:bg-[#141E3A] border border-[#DDE5FA] dark:border-[#24325B] shadow-sm overflow-hidden divide-y divide-[#ECF1FD] dark:divide-[#233159]">
            {filteredJobs.map(renderOpportunityRow)}
          </div>
        )}
      </section>

      {/* Upcoming Events */}
      <section aria-labelledby="upcoming-events-heading" className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 id="upcoming-events-heading" className="font-display text-2xl font-extrabold tracking-[-0.025em] text-[#1B2559] dark:text-white">
              Live sprints &amp; hiring days
            </h2>
            <p className="text-[14.5px] font-medium text-[#475586] dark:text-[#A8B7E3] mt-1">
              Build live, earn blind shortlist calls, and join bilingual prep clinics.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectCategory('competitions')}
            className="hidden sm:inline-flex items-center gap-1 text-sm font-bold text-[#2554E8] dark:text-[#89AEFF] hover:underline whitespace-nowrap shrink-0"
          >
            <span>All challenges</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {filteredEvents.map((event) => {
            const going = rsvpEventIds.includes(event.id);
            const dateStamp = splitShortDate(event.date);
            return (
              <article
                key={event.id}
                className="group card-energetic rounded-2xl overflow-hidden flex flex-col hover:-translate-y-1"
              >
                <button
                  type="button"
                  onClick={() => onOpenEvent(event)}
                  className="relative block w-full aspect-[4/3] overflow-hidden bg-[#EEF3FF] dark:bg-[#192547] text-left"
                >
                  <SafeImage
                    src={event.image}
                    alt={event.title}
                    fallbackTitle={event.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#1B2559]/50 via-transparent to-transparent" aria-hidden="true" />
                  <div className="absolute top-3.5 left-3.5 w-12 rounded-xl bg-white/95 backdrop-blur-sm text-center py-1.5 shadow-md">
                    <p className="text-[9.5px] font-extrabold tracking-[0.06em] text-[#F96432] leading-none">
                      {dateStamp.month}
                    </p>
                    <p className="font-display text-[17px] font-extrabold text-[#1B2559] leading-tight mt-0.5 tabular-nums">
                      {dateStamp.day}
                    </p>
                  </div>
                </button>

                <div className="p-5 flex flex-col flex-1">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#5C6994] dark:text-[#8FA0D4]">
                    <span className="font-bold text-[#2554E8] dark:text-[#89AEFF]">{event.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{event.format}</span>
                  </div>
                  <button type="button" onClick={() => onOpenEvent(event)} className="text-left mt-2">
                    <h3 className="font-display text-[17px] font-extrabold text-[#1B2559] dark:text-white group-hover:text-[#2554E8] transition-colors leading-snug">
                      {event.title}
                    </h3>
                  </button>
                  <p className="text-[12.5px] font-medium text-[#5C6994] dark:text-[#96A7DA] mt-2">
                    {event.host} · {event.time}
                  </p>

                  <div className="mt-auto pt-4 flex items-center justify-between gap-2 border-t border-[#ECF1FD] dark:border-[#233159]">
                    <span className="text-xs font-semibold text-[#5C6994] dark:text-[#96A7DA] tabular-nums">
                      {event.attendees + (going ? 1 : 0)} joined
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleRsvp(event.id)}
                      className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                        going
                          ? 'bg-[#E6F9F1] text-[#0A7D56] border border-[#9FE8CC]'
                          : 'bg-[#EEF3FF] hover:bg-[#2554E8] text-[#2554E8] hover:text-white'
                      }`}
                    >
                      {going ? 'Registered' : 'RSVP now'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Company Cohorts */}
      <section aria-labelledby="company-offers-heading" className="space-y-5">
        <div>
          <h2 id="company-offers-heading" className="font-display text-2xl font-extrabold tracking-[-0.025em] text-[#1B2559] dark:text-white">
            Featured merit-first cohorts
          </h2>
          <p className="text-[14.5px] font-medium text-[#475586] dark:text-[#A8B7E3] mt-1">
            Employers committed to blind shortlists, clear task rubrics, and feedback even if not selected.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredOffers.map((offer) => (
            <button
              key={offer.id}
              type="button"
              onClick={() => onOpenOffer(offer)}
              className="group card-energetic text-left p-6 rounded-2xl flex flex-col justify-between gap-4 hover:-translate-y-0.5"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-4 min-w-0">
                  <CompanyMonogram code={offer.companyCode} accent={offer.companyAccent} size="lg" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#5C6994] dark:text-[#96A7DA]">
                      {offer.company} · {offer.location}
                    </p>
                    <h3 className="font-display text-[17.5px] font-extrabold text-[#1B2559] dark:text-white group-hover:text-[#2554E8] transition-colors mt-1 leading-snug">
                      {offer.programTitle}
                    </h3>
                  </div>
                </div>
                <span className="p-2 rounded-xl text-[#5C6994] group-hover:text-[#2554E8] group-hover:bg-[#EEF3FF] shrink-0">
                  <ArrowUpRight className="w-4 h-4" />
                </span>
              </div>

              <p className="text-[14px] font-semibold text-[#34406B] dark:text-[#C5D1F5] leading-relaxed">
                {offer.headlineOffer}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#ECF1FD] dark:border-[#233159] text-xs tabular-nums">
                <span className="font-mono text-[14.5px] font-bold text-[#0EA874]">
                  {offer.compensationRange}
                </span>
                <span className="font-semibold text-[#5C6994] dark:text-[#96A7DA]">
                  {offer.openRoles} roles · Closes {offer.closingDate}
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Tech Briefs */}
      <section aria-labelledby="tech-briefs-strip-heading" className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 id="tech-briefs-strip-heading" className="font-display text-2xl font-extrabold tracking-[-0.025em] text-[#1B2559] dark:text-white">
              Quick prep reads
            </h2>
            <p className="text-[14.5px] font-medium text-[#475586] dark:text-[#A8B7E3] mt-1">
              Short text-first notes on blind hiring, AI-pair tasks, and low-data web craft.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectCategory('tech')}
            className="hidden sm:inline-flex items-center gap-1 text-sm font-bold text-[#2554E8] dark:text-[#89AEFF] hover:underline whitespace-nowrap shrink-0"
          >
            <span>All notes</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {briefs.slice(0, 3).map((brief) => (
            <button
              key={brief.id}
              type="button"
              onClick={() => onOpenBrief(brief)}
              className="group card-energetic text-left p-6 rounded-2xl flex flex-col justify-between gap-4 hover:-translate-y-0.5"
            >
              <div>
                <p className="text-xs font-bold text-[#F96432]">
                  {brief.category} · {brief.readTime}
                </p>
                <h3 className="font-display text-[16px] font-extrabold text-[#1B2559] dark:text-white group-hover:text-[#2554E8] transition-colors mt-2 leading-snug">
                  {brief.title}
                </h3>
                <p className="text-[13.5px] font-medium text-[#475586] dark:text-[#A8B7E3] mt-2 line-clamp-2 leading-relaxed">
                  {brief.excerpt}
                </p>
              </div>
              <span className="text-xs font-bold text-[#2554E8] dark:text-[#89AEFF] inline-flex items-center gap-1">
                <span>Read note</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
