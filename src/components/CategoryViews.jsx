import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { CompanyMonogram, SafeImage } from './BrandMark';
import { localizeOpportunity } from '../data/translations';

export function JobsOrInternshipsView({
  kind,
  lang,
  t,
  opportunities,
  searchQuery,
  savedIds,
  appliedIds,
  onToggleSave,
  onOpenOpportunity,
}) {
  const [workMode, setWorkMode] = useState('All');
  const q = searchQuery.trim().toLowerCase();

  const items = useMemo(
    () =>
      opportunities
        .filter((o) => o.kind === kind)
        .filter((o) => workMode === 'All' || o.workMode === workMode)
        .filter(
          (o) =>
            !q ||
            o.title.toLowerCase().includes(q) ||
            o.company.toLowerCase().includes(q) ||
            o.domain.toLowerCase().includes(q) ||
            o.location.toLowerCase().includes(q)
        ),
    [opportunities, kind, workMode, q]
  );
  const filters = [
    ['All', t.filterAll],
    ['Remote', t.filterRemote],
    ['Hybrid', t.filterHybrid],
    ['On-site', t.filterOnsite],
  ];

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DDE5FA] dark:border-[#24325B] pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#1B2559] dark:text-white">
            {kind === 'job' ? t.openJobsTitle : t.paidInternshipsTitle}
          </h1>
          <p className="text-sm text-[#475586] dark:text-[#96A7DA] mt-1">
            {kind === 'job' ? t.jobsDescription : t.internshipsDescription}
          </p>
        </div>
        <div className="inline-flex items-center p-1 rounded-xl bg-[#E8EEFC] dark:bg-[#1A2547]/80 self-start sm:self-auto">
          {filters.map(([m, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => setWorkMode(m)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                workMode === m
                  ? 'bg-white text-[#1B2559] shadow-xs dark:bg-[#141E3A] dark:text-white'
                  : 'text-[#475586] hover:text-[#1B2559] dark:text-[#96A7DA] dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white dark:bg-[#141E3A] border border-[#DDE5FA] dark:border-[#24325B] text-center text-sm text-[#475586] dark:text-[#96A7DA]">
          {t.noJobsFound.replace(
            '{kind}',
            kind === 'job' ? t.noJobsKind : t.noInternshipsKind
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((opp) => {
            const isSaved = savedIds.includes(opp.id);
            const isApplied = appliedIds.includes(opp.id);
            const text = localizeOpportunity(opp, lang);
            return (
              <article
                key={opp.id}
                className="p-6 bg-white dark:bg-[#141E3A] border border-[#DDE5FA] dark:border-[#24325B] rounded-2xl hover:border-[#94A3B8] dark:hover:border-slate-600 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-5"
              >
                <div className="flex items-start gap-4 min-w-0 flex-1">
                  <CompanyMonogram code={opp.companyCode} accent={opp.companyAccent} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#5C6994] dark:text-[#96A7DA] mb-1">
                      <span className="font-semibold text-[#34406B] dark:text-slate-200">{opp.company}</span>
                      <span aria-hidden="true">·</span>
                      <span>{text.domain}</span>
                      <span aria-hidden="true">·</span>
                      <span>{text.posted}</span>
                    </div>
                    <button type="button" onClick={() => onOpenOpportunity(opp)} className="text-left">
                      <h2 className="font-display text-[17px] font-semibold text-[#1B2559] dark:text-white hover:text-[#2554E8] dark:hover:text-[#89AEFF] transition-colors">
                        {text.title}
                      </h2>
                    </button>
                    <p className="text-sm text-[#475586] dark:text-[#96A7DA] mt-1.5 line-clamp-2">
                      {text.summary}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2.5 text-[13px] text-[#475586] dark:text-[#C5D1F5] mt-2.5 tabular-nums">
                      <span>{text.location}</span>
                      <span aria-hidden="true">·</span>
                      <span>{text.workMode}</span>
                      <span aria-hidden="true">·</span>
                      <span>{text.duration ?? text.experience}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-[#1B2559] dark:text-white">{opp.salary}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleSave(opp.id)}
                    aria-label={isSaved ? t.removeSavedRoleLabel : t.saveRoleLabel}
                    className={`h-10 w-10 rounded-xl border flex items-center justify-center transition-colors ${
                      isSaved
                        ? 'border-[#2554E8] bg-[#EEF3FF] text-[#2554E8] dark:border-[#89AEFF] dark:bg-[#1A2547] dark:text-[#89AEFF]'
                        : 'border-[#DDE5FA] dark:border-[#2B3D70] text-[#5C6994] hover:bg-[#F2F4F7] dark:text-[#96A7DA] dark:hover:bg-[#1D2B52]'
                    }`}
                  >
                    <Bookmark className="w-4 h-4" fill={isSaved ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenOpportunity(opp)}
                    className={`h-10 px-5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                      isApplied
                        ? 'bg-[#E6F9F1] text-[#0A7D56] border border-[#9FE8CC] dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                        : 'bg-[#2554E8] hover:bg-[#1B3FB8] text-white'
                    }`}
                  >
                    {isApplied ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>{t.appliedLabel}</span>
                      </>
                    ) : (
                      <span>{t.viewAndApplyLabel}</span>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function CompetitionsView({
  competitions,
  searchQuery,
  registeredIds,
  onToggleRegister,
}) {
  const q = searchQuery.trim().toLowerCase();
  const filtered = competitions.filter(
    (c) =>
      !q ||
      c.title.toLowerCase().includes(q) ||
      c.host.toLowerCase().includes(q) ||
      c.track.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-6 pb-12">
      <div className="border-b border-[#DDE5FA] dark:border-[#24325B] pb-5">
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#1B2559] dark:text-white">
          Competitions &amp; build challenges
        </h1>
        <p className="text-sm text-[#475586] dark:text-[#96A7DA] mt-1">
          Showcase practical engineering craft with open-submission challenges and fast-track hiring prizes.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {filtered.map((comp) => {
          const joined = registeredIds.includes(comp.id);
          return (
            <article
              key={comp.id}
              className="p-6 sm:p-7 rounded-2xl bg-white dark:bg-[#141E3A] border border-[#DDE5FA] dark:border-[#24325B] flex flex-col justify-between gap-5"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs text-[#5C6994] dark:text-[#96A7DA]">
                  <span className="font-semibold text-[#34406B] dark:text-slate-200">{comp.host}</span>
                  <span aria-hidden="true">·</span>
                  <span>{comp.track}</span>
                  <span aria-hidden="true">·</span>
                  <span>{comp.difficulty}</span>
                </div>
                <h2 className="font-display text-lg font-semibold text-[#1B2559] dark:text-white leading-snug">
                  {comp.title}
                </h2>
                <p className="text-sm text-[#475586] dark:text-[#C5D1F5] leading-relaxed">
                  {comp.description}
                </p>
                <div className="pt-2 space-y-1">
                  <p className="text-xs font-medium text-[#34406B] dark:text-[#C5D1F5]">Deliverables</p>
                  <ul className="text-xs text-[#475586] dark:text-[#96A7DA] space-y-1 list-disc list-inside">
                    {comp.deliverables.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-4 border-t border-[#DDE5FA] dark:border-[#24325B] flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-[#475586] dark:text-[#C5D1F5] tabular-nums space-y-0.5">
                  <p className="font-mono font-semibold text-[#1B2559] dark:text-white text-sm">
                    {comp.prizePool} prize pool
                  </p>
                  <p className="text-[#5C6994] dark:text-[#96A7DA]">
                    Due {comp.deadline} · {comp.teamSize} · {comp.participants + (joined ? 1 : 0)} entered
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleRegister(comp.id)}
                  className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                    joined
                      ? 'bg-[#E6F9F1] text-[#0A7D56] border border-[#9FE8CC] dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                      : 'bg-[#2554E8] hover:bg-[#1B3FB8] text-white'
                  }`}
                >
                  {joined ? 'Registered' : 'Register team'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function HiringSamplesView({
  samples,
  searchQuery,
  savedIds,
  onToggleSave,
}) {
  const [expandedId, setExpandedId] = useState(samples[0]?.id ?? null);
  const q = searchQuery.trim().toLowerCase();
  const filtered = samples.filter(
    (s) =>
      !q ||
      s.title.toLowerCase().includes(q) ||
      s.company.toLowerCase().includes(q) ||
      s.roleTrack.toLowerCase().includes(q) ||
      s.format.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-6 pb-12">
      <div className="border-b border-[#DDE5FA] dark:border-[#24325B] pb-5">
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#1B2559] dark:text-white">
          Hiring samples
        </h1>
        <p className="text-sm text-[#475586] dark:text-[#96A7DA] mt-1">
          Practice with actual take-home exercises, code review prompts, and grading rubrics shared by partner teams.
        </p>
      </div>

      <div className="space-y-4">
        {filtered.map((sample) => {
          const isExpanded = expandedId === sample.id;
          const isSaved = savedIds.includes(sample.id);
          return (
            <article
              key={sample.id}
              className="rounded-2xl bg-white dark:bg-[#141E3A] border border-[#DDE5FA] dark:border-[#24325B] overflow-hidden"
            >
              <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#5C6994] dark:text-[#96A7DA] mb-1">
                    <span className="font-semibold text-[#34406B] dark:text-slate-200">{sample.company}</span>
                    <span aria-hidden="true">·</span>
                    <span>{sample.roleTrack}</span>
                    <span aria-hidden="true">·</span>
                    <span>{sample.format}</span>
                    <span aria-hidden="true">·</span>
                    <span>{sample.difficulty}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{sample.estimatedTime}</span>
                  </div>
                  <h2 className="font-display text-[17px] font-semibold text-[#1B2559] dark:text-white">
                    {sample.title}
                  </h2>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleSave(sample.id)}
                    aria-label={isSaved ? 'Remove sample bookmark' : 'Bookmark sample'}
                    className={`h-9 w-9 rounded-lg border flex items-center justify-center transition-colors ${
                      isSaved
                        ? 'border-[#2554E8] bg-[#EEF3FF] text-[#2554E8] dark:border-[#89AEFF] dark:bg-[#1A2547] dark:text-[#89AEFF]'
                        : 'border-[#DDE5FA] dark:border-[#2B3D70] text-[#5C6994] hover:bg-[#F2F4F7] dark:text-[#96A7DA] dark:hover:bg-[#1D2B52]'
                    }`}
                  >
                    <Bookmark className="w-4 h-4" fill={isSaved ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : sample.id)}
                    className="h-9 px-3.5 rounded-lg border border-[#DDE5FA] dark:border-[#2B3D70] text-sm font-medium text-[#34406B] dark:text-slate-200 hover:bg-[#F2F4F7] dark:hover:bg-[#1D2B52] flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <span>{isExpanded ? 'Hide guide' : 'Inspect prompt'}</span>
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {isExpanded && (
                <div className="px-6 pb-6 pt-5 border-t border-[#DDE5FA] dark:border-[#24325B] bg-[#F4F7FF] dark:bg-[#111A33] space-y-4">
                  <div>
                    <h3 className="text-xs font-semibold text-[#34406B] dark:text-[#C5D1F5] mb-1">
                      Task prompt
                    </h3>
                    <p className="text-sm text-[#475586] dark:text-[#C5D1F5] leading-relaxed max-w-3xl">
                      {sample.prompt}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <h3 className="text-xs font-semibold text-[#34406B] dark:text-[#C5D1F5] mb-1.5">
                        What reviewers look for
                      </h3>
                      <ul className="space-y-1.5 text-xs text-[#475586] dark:text-[#96A7DA] list-disc list-inside">
                        {sample.evaluationCriteria.map((c) => (
                          <li key={c}>{c}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h3 className="text-xs font-semibold text-[#34406B] dark:text-[#C5D1F5] mb-1.5">
                        Approach hint
                      </h3>
                      <p className="text-xs text-[#475586] dark:text-[#96A7DA] leading-relaxed">
                        {sample.starterHint}
                      </p>
                    </div>
                  </div>
                  {sample.sampleCode && (
                    <div>
                      <h3 className="text-xs font-semibold text-[#34406B] dark:text-[#C5D1F5] mb-1.5">
                        Reference snippet
                      </h3>
                      <pre className="p-4 rounded-xl bg-[#1B2559] text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                        <code>{sample.sampleCode}</code>
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function TechBriefsView({
  briefs,
  searchQuery,
  savedIds,
  onToggleSave,
  onOpenBrief,
}) {
  const q = searchQuery.trim().toLowerCase();
  const filtered = briefs.filter(
    (b) =>
      !q ||
      b.title.toLowerCase().includes(q) ||
      b.category.toLowerCase().includes(q) ||
      b.excerpt.toLowerCase().includes(q)
  );

  const [featured, ...rest] = filtered;

  return (
    <div className="space-y-6 pb-12">
      <div className="border-b border-[#DDE5FA] dark:border-[#24325B] pb-5">
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#1B2559] dark:text-white">
          New technology info
        </h1>
        <p className="text-sm text-[#475586] dark:text-[#96A7DA] mt-1">
          Engineering notes on emerging frameworks, browser capabilities, and systems patterns teams are hiring for now.
        </p>
      </div>

      {featured && (
        <article className="rounded-2xl overflow-hidden bg-white dark:bg-[#141E3A] border border-[#DDE5FA] dark:border-[#24325B] grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <button
            type="button"
            onClick={() => onOpenBrief(featured)}
            className="lg:col-span-5 block w-full min-h-[240px] overflow-hidden bg-slate-900"
          >
            <SafeImage
              src={featured.image}
              alt={featured.title}
              fallbackTitle={featured.title}
              className="w-full h-full object-cover"
            />
          </button>
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5">
            <div>
              <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#5C6994] dark:text-[#96A7DA] mb-2">
                <span className="font-semibold text-[#2554E8] dark:text-[#89AEFF]">{featured.category}</span>
                <span aria-hidden="true">·</span>
                <span>{featured.published}</span>
                <span aria-hidden="true">·</span>
                <span>{featured.readTime}</span>
              </div>
              <button type="button" onClick={() => onOpenBrief(featured)} className="text-left">
                <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#1B2559] dark:text-white hover:text-[#2554E8] dark:hover:text-[#89AEFF] transition-colors text-balance">
                  {featured.title}
                </h2>
              </button>
              <p className="text-sm text-[#475586] dark:text-[#C5D1F5] mt-2.5 leading-relaxed">
                {featured.excerpt}
              </p>
            </div>
            <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#DDE5FA] dark:border-[#24325B]">
              <span className="text-xs text-[#5C6994] dark:text-[#96A7DA]">
                By {featured.author}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onToggleSave(featured.id)}
                  aria-label="Bookmark brief"
                  className={`h-9 w-9 rounded-lg border flex items-center justify-center transition-colors ${
                    savedIds.includes(featured.id)
                      ? 'border-[#2554E8] bg-[#EEF3FF] text-[#2554E8] dark:border-[#89AEFF] dark:bg-[#1A2547] dark:text-[#89AEFF]'
                      : 'border-[#DDE5FA] dark:border-[#2B3D70] text-[#5C6994] hover:bg-[#F2F4F7] dark:text-[#96A7DA] dark:hover:bg-[#1D2B52]'
                  }`}
                >
                  <Bookmark className="w-4 h-4" fill={savedIds.includes(featured.id) ? 'currentColor' : 'none'} />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenBrief(featured)}
                  className="h-9 px-4 rounded-lg bg-[#2554E8] hover:bg-[#1B3FB8] text-white text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>Read brief</span>
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </article>
      )}

      {rest.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {rest.map((brief) => {
            const isSaved = savedIds.includes(brief.id);
            return (
              <article
                key={brief.id}
                className="p-6 rounded-2xl bg-white dark:bg-[#141E3A] border border-[#DDE5FA] dark:border-[#24325B] flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-1.5 text-xs text-[#5C6994] dark:text-[#96A7DA] mb-2">
                    <span className="font-semibold text-[#34406B] dark:text-[#C5D1F5]">{brief.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{brief.readTime}</span>
                  </div>
                  <button type="button" onClick={() => onOpenBrief(brief)} className="text-left">
                    <h3 className="font-display text-base font-semibold text-[#1B2559] dark:text-white hover:text-[#2554E8] dark:hover:text-[#89AEFF] transition-colors leading-snug">
                      {brief.title}
                    </h3>
                  </button>
                  <p className="text-sm text-[#475586] dark:text-[#96A7DA] mt-2 line-clamp-3 leading-relaxed">
                    {brief.excerpt}
                  </p>
                </div>
                <div className="pt-3 border-t border-[#DDE5FA] dark:border-[#24325B] flex items-center justify-between gap-2">
                  <span className="text-xs text-[#5C6994] dark:text-[#96A7DA]">{brief.published}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleSave(brief.id)}
                      aria-label="Bookmark brief"
                      className={`p-1.5 rounded-md transition-colors ${
                        isSaved
                          ? 'text-[#2554E8] dark:text-[#89AEFF]'
                          : 'text-[#5C6994] hover:text-[#1B2559] dark:text-[#96A7DA] dark:hover:text-white'
                      }`}
                    >
                      <Bookmark className="w-4 h-4" fill={isSaved ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenBrief(brief)}
                      className="text-xs font-medium text-[#2554E8] dark:text-[#89AEFF] hover:underline"
                    >
                      Read
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
