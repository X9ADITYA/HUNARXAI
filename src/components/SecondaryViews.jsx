import { useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  EyeOff,
  Lock,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { ASSETS } from '../data/platformData';
import { CompanyMonogram, SafeImage } from './BrandMark';

export function DashboardView({
  user,
  applications,
  opportunities,
  savedIds,
  onSelectView,
  onOpenOpportunity,
}) {
  const interviewCalls = applications.filter((a) => a.status === 'Interview Call').length;
  const recommended = opportunities.filter((o) => o.feedBucket === 'recommended').slice(0, 3);
  const rp = user.resumePoints;
  const rpTotal = rp.projects + rp.skills + rp.internship + rp.courses;

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DDE5FA] dark:border-[#24325B] pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0EA874]">
            <EyeOff className="w-4 h-4" />
            Blind ID: {user.blindId} · Identity Hidden Until You Accept
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1B2559] dark:text-white mt-1">
            Welcome back, {user.name.split(' ')[0]}
          </h1>
          <p className="text-sm font-medium text-[#475586] dark:text-[#A8B7E3] mt-1">
            Track your blind applications, tests, free prep modules, and interview reveals.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSelectView('entry-test')}
          className="px-5 py-2.5 rounded-xl bg-[#F96432] hover:bg-[#EA5422] text-white text-sm font-extrabold inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap"
        >
          <span>Open Entry Test (25m)</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Active applications', value: applications.length, target: 'applications', accent: 'text-[#1B2559] dark:text-white' },
          { label: 'Interview calls', value: interviewCalls, target: 'applications', accent: 'text-[#F96432]' },
          { label: 'Resume points (post-test)', value: `${rpTotal}/20`, target: 'resume', accent: 'text-[#0EA874]' },
          { label: 'Saved items', value: savedIds.length, target: 'saved', accent: 'text-[#2554E8] dark:text-[#89AEFF]' },
        ].map((stat) => (
          <button
            key={stat.label}
            type="button"
            onClick={() => onSelectView(stat.target)}
            className="card-energetic text-left p-5 rounded-2xl"
          >
            <p className="text-xs font-bold text-[#5C6994] dark:text-[#96A7DA]">{stat.label}</p>
            <p className={`font-display text-3xl font-extrabold mt-1 tabular-nums ${stat.accent}`}>
              {stat.value}
            </p>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 card-energetic rounded-2xl overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5ECFC] dark:border-[#233159]">
            <h2 className="font-display text-base font-extrabold text-[#1B2559] dark:text-white">
              Your blind applications
            </h2>
            <button
              type="button"
              onClick={() => onSelectView('applications')}
              className="text-xs font-bold text-[#2554E8] dark:text-[#89AEFF] hover:underline"
            >
              Manage &amp; Reveal
            </button>
          </div>
          <div className="divide-y divide-[#ECF1FD] dark:divide-[#233159]">
            {applications.slice(0, 5).map((app) => {
              const opp = opportunities.find((o) => o.id === app.opportunityId);
              if (!opp) return null;
              return (
                <button
                  key={app.opportunityId}
                  type="button"
                  onClick={() => onOpenOpportunity(opp)}
                  className="w-full text-left px-6 py-4 hover:bg-[#F4F7FF] dark:hover:bg-[#192445] transition-colors flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CompanyMonogram code={opp.companyCode} accent={opp.companyAccent} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1B2559] dark:text-white truncate">
                        {opp.title}
                      </p>
                      <p className="text-xs font-medium text-[#5C6994] dark:text-[#96A7DA] truncate">
                        {opp.company} · {app.nextStep}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 ${
                      app.status === 'Interview Call'
                        ? 'bg-[#FFF3ED] text-[#D94618]'
                        : 'bg-[#EEF3FF] text-[#2554E8]'
                    }`}
                  >
                    {app.status}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 card-energetic p-6 rounded-2xl space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-extrabold text-[#1B2559] dark:text-white">
              Resume Points Breakdown
            </h2>
            <span className="font-mono text-sm font-extrabold text-[#0EA874] tabular-nums">
              {rpTotal}/20
            </span>
          </div>
          <p className="text-xs font-medium text-[#5C6994] dark:text-[#96A7DA]">
            Shown to companies ONLY after your test is scored. Zero points for college, name, marks, age, or gender.
          </p>
          <div className="space-y-3 text-xs font-bold">
            {[
              { label: 'Projects that work & can explain', val: rp.projects, max: 10 },
              { label: 'Skills backed by project or test', val: rp.skills, max: 5 },
              { label: 'Internship, freelance or volunteer', val: rp.internship, max: 3 },
              { label: 'Completed courses', val: rp.courses, max: 2 },
            ].map((item) => (
              <div key={item.label} className="space-y-1">
                <div className="flex justify-between text-[#34406B] dark:text-[#C5D1F5]">
                  <span>{item.label}</span>
                  <span className="font-mono text-[#2554E8] dark:text-[#89AEFF]">
                    {item.val}/{item.max}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#EEF3FF] dark:bg-[#1B284C] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#2554E8]"
                    style={{ width: `${(item.val / item.max) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="space-y-4">
        <h2 className="font-display text-base font-extrabold text-[#1B2559] dark:text-white">
          Recommended blind roles
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {recommended.map((opp) => (
            <button
              key={opp.id}
              type="button"
              onClick={() => onOpenOpportunity(opp)}
              className="card-energetic text-left p-5 rounded-2xl space-y-2"
            >
              <p className="text-xs font-bold text-[#5C6994] dark:text-[#96A7DA]">
                {opp.company} · {opp.workMode}
              </p>
              <p className="font-display text-sm font-extrabold text-[#1B2559] dark:text-white leading-snug">
                {opp.title}
              </p>
              <p className="text-xs font-mono font-bold text-[#0EA874] tabular-nums">
                {opp.salary}
              </p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

export function ApplicationsView({
  applications,
  opportunities,
  acceptedIds,
  onAcceptInterviewCall,
  onWithdraw,
  onOpenOpportunity,
}) {
  return (
    <div className="space-y-6 pb-16">
      <div className="border-b border-[#DDE5FA] dark:border-[#24325B] pb-5">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1B2559] dark:text-white">
          My Blind Applications &amp; Identity Reveal
        </h1>
        <p className="text-sm font-medium text-[#475586] dark:text-[#A8B7E3] mt-1">
          Companies call you by Blind ID (<span className="font-mono font-bold text-[#2554E8]">C-104</span>). Personal details unlock ONLY when you accept an interview call.
        </p>
      </div>

      {applications.length === 0 ? (
        <div className="card-energetic p-10 rounded-2xl text-center text-sm font-medium text-[#475586]">
          No active applications yet.
        </div>
      ) : (
        <div className="space-y-4">
          {applications.map((app) => {
            const opp = opportunities.find((o) => o.id === app.opportunityId);
            if (!opp) return null;
            const isCall = app.status === 'Interview Call';
            const isRevealed = acceptedIds.includes(app.blindId ?? 'C-104') && isCall;

            return (
              <article
                key={app.opportunityId}
                className={`card-energetic rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 ${
                  isCall ? 'ring-2 ring-[#F96432]/40' : ''
                }`}
              >
                <div className="flex items-start gap-4 min-w-0">
                  <CompanyMonogram code={opp.companyCode} accent={opp.companyAccent} size="lg" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                      <span className="text-[#2E3C73] dark:text-[#C5D1F5]">{opp.company}</span>
                      <span className="font-mono px-2 py-0.5 rounded-full bg-[#EEF3FF] text-[#2554E8]">
                        ID: {app.blindId ?? 'C-104'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full ${
                          isRevealed
                            ? 'bg-[#E6F9F1] text-[#0A7D56]'
                            : isCall
                              ? 'bg-[#FFF3ED] text-[#D94618]'
                              : 'bg-[#F4F7FF] text-[#5C6994]'
                        }`}
                      >
                        {isRevealed ? 'Identity Revealed ✓' : app.status}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenOpportunity(opp)}
                      className="text-left mt-1"
                    >
                      <h2 className="font-display text-lg font-extrabold text-[#1B2559] dark:text-white hover:text-[#2554E8]">
                        {opp.title}
                      </h2>
                    </button>
                    <p className="text-xs font-medium text-[#475586] dark:text-[#A8B7E3] mt-1">
                      {app.nextStep} · Applied {app.appliedDate}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  {app.score100 && (
                    <span className="px-3 py-1.5 rounded-xl bg-[#EEF3FF] dark:bg-[#1E2E5E] font-mono text-sm font-extrabold text-[#2554E8] dark:text-[#92B4FF] tabular-nums">
                      Score {app.score100}/100
                    </span>
                  )}

                  {isCall && !isRevealed && (
                    <button
                      type="button"
                      onClick={() => onAcceptInterviewCall(app.blindId ?? 'C-104')}
                      className="h-10 px-5 rounded-xl bg-[#F96432] hover:bg-[#EA5422] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm"
                    >
                      <Unlock className="w-4 h-4" />
                      <span>Accept Call &amp; Reveal Identity</span>
                    </button>
                  )}

                  {isRevealed && (
                    <span className="h-10 px-4 rounded-xl bg-[#E6F9F1] text-[#0A7D56] text-xs font-extrabold inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" /> Details Shared with Company
                    </span>
                  )}

                  {!isCall && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#5C6994]">
                      <Lock className="w-3.5 h-3.5" /> Identity Locked
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => onWithdraw(app.opportunityId)}
                    aria-label="Withdraw application"
                    className="p-2 rounded-lg text-[#5C6994] hover:text-[#D94618] hover:bg-[#FFF3ED]"
                  >
                    <Trash2 className="w-4 h-4" />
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

export function SavedView({
  savedIds,
  opportunities,
  samples,
  briefs,
  onToggleSave,
  onOpenOpportunity,
  onOpenBrief,
}) {
  const savedOpps = opportunities.filter((o) => savedIds.includes(o.id));
  const savedSamples = samples.filter((s) => savedIds.includes(s.id));
  const savedBriefs = briefs.filter((b) => savedIds.includes(b.id));
  const total = savedOpps.length + savedSamples.length + savedBriefs.length;

  return (
    <div className="space-y-6 pb-16">
      <div className="border-b border-[#DDE5FA] dark:border-[#24325B] pb-5">
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1B2559] dark:text-white">
          Saved items
        </h1>
        <p className="text-sm font-medium text-[#475586] dark:text-[#A8B7E3] mt-1">
          Bookmarked blind roles, practice task guides, and quick prep reads.
        </p>
      </div>

      {total === 0 ? (
        <div className="card-energetic p-10 rounded-2xl text-center text-sm font-medium text-[#475586]">
          No saved items yet.
        </div>
      ) : (
        <div className="space-y-6">
          {savedOpps.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-extrabold text-[#1B2559] dark:text-white">
                Roles &amp; internships ({savedOpps.length})
              </h2>
              {savedOpps.map((opp) => (
                <div key={opp.id} className="card-energetic p-5 rounded-2xl flex items-center justify-between gap-4">
                  <button type="button" onClick={() => onOpenOpportunity(opp)} className="flex items-center gap-3 text-left min-w-0">
                    <CompanyMonogram code={opp.companyCode} accent={opp.companyAccent} />
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#1B2559] dark:text-white truncate">{opp.title}</p>
                      <p className="text-xs font-medium text-[#5C6994] dark:text-[#96A7DA]">{opp.company} · {opp.salary}</p>
                    </div>
                  </button>
                  <button type="button" onClick={() => onToggleSave(opp.id)} className="p-2 text-[#2554E8]">
                    <Bookmark className="w-4 h-4" fill="currentColor" />
                  </button>
                </div>
              ))}
            </section>
          )}
          {savedSamples.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-extrabold text-[#1B2559] dark:text-white">
                Task guides ({savedSamples.length})
              </h2>
              {savedSamples.map((s) => (
                <div key={s.id} className="card-energetic p-5 rounded-2xl flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-extrabold text-[#1B2559] dark:text-white">{s.title}</p>
                    <p className="text-xs font-medium text-[#5C6994]">{s.company} · {s.format}</p>
                  </div>
                  <button type="button" onClick={() => onToggleSave(s.id)} className="p-2 text-[#2554E8]">
                    <Bookmark className="w-4 h-4" fill="currentColor" />
                  </button>
                </div>
              ))}
            </section>
          )}
          {savedBriefs.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-extrabold text-[#1B2559] dark:text-white">
                Tech briefs ({savedBriefs.length})
              </h2>
              {savedBriefs.map((b) => (
                <div key={b.id} className="card-energetic p-5 rounded-2xl flex items-center justify-between gap-4">
                  <button type="button" onClick={() => onOpenBrief(b)} className="text-left">
                    <p className="text-sm font-extrabold text-[#1B2559] dark:text-white hover:text-[#2554E8]">{b.title}</p>
                    <p className="text-xs font-medium text-[#5C6994]">{b.category} · {b.readTime}</p>
                  </button>
                  <button type="button" onClick={() => onToggleSave(b.id)} className="p-2 text-[#2554E8]">
                    <Bookmark className="w-4 h-4" fill="currentColor" />
                  </button>
                </div>
              ))}
            </section>
          )}
        </div>
      )}
    </div>
  );
}

export function ResumeProfileView({ user, onUpdateUser }) {
  const [newSkill, setNewSkill] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const handleAddSkill = () => {
    const trimmed = newSkill.trim();
    if (!trimmed || user.skills.includes(trimmed)) return;
    onUpdateUser({ skills: [...user.skills, trimmed] });
    setNewSkill('');
  };

  const rp = user.resumePoints;
  const rpTotal = rp.projects + rp.skills + rp.internship + rp.courses;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setSavedNotice(true);
        setTimeout(() => setSavedNotice(false), 2200);
      }}
      className="space-y-6 pb-16 max-w-3xl"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DDE5FA] dark:border-[#24325B] pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0EA874]">
            <ShieldCheck className="w-4 h-4" />
            Private Profile · Hidden from Companies Until Interview Accept
          </span>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1B2559] dark:text-white mt-1">
            Private Profile &amp; Resume Points ({rpTotal}/20)
          </h1>
        </div>
        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-[#2554E8] hover:bg-[#1B3FB8] text-white text-sm font-bold inline-flex items-center gap-1.5"
        >
          {savedNotice ? (
            <>
              <Check className="w-4 h-4" /> <span>Saved</span>
            </>
          ) : (
            <span>Save profile</span>
          )}
        </button>
      </div>

      {/* Privacy Shield Alert */}
      <div className="p-4 rounded-2xl bg-[#EEF3FF] dark:bg-[#19274D] border border-[#CFE0FF] dark:border-[#2B407A] flex items-start gap-3 text-xs font-semibold text-[#1B3FB8] dark:text-[#A9C2FF]">
        <Lock className="w-4 h-4 shrink-0 mt-0.5" />
        <p>
          <strong>Identity Shield:</strong> Your Name, College, Marks/CGPA, GitHub, LeetCode, HackerRank, and Project URLs are <strong>never shown</strong> during blind review. Degree is shown only if a job requires it. We never ask for age.
        </p>
      </div>

      <div className="card-energetic p-6 rounded-2xl space-y-5">
        <div className="flex items-center gap-4">
          <SafeImage
            src={ASSETS.userAvatar}
            alt={user.name}
            className="w-16 h-16 rounded-full object-cover ring-2 ring-[#2554E8]/30"
          />
          <div>
            <p className="font-display text-lg font-extrabold text-[#1B2559] dark:text-white">{user.name}</p>
            <p className="text-xs font-mono font-bold text-[#2554E8]">Blind ID: {user.blindId} · {user.experienceLevel}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            { label: 'Full name (Hidden)', key: 'name', type: 'text' },
            { label: 'College / Education (Hidden)', key: 'college', type: 'text' },
            { label: 'GitHub URL (Hidden)', key: 'githubUrl', type: 'url' },
            { label: 'LeetCode URL (Hidden)', key: 'leetcodeUrl', type: 'url' },
            { label: 'HackerRank URL (Hidden)', key: 'hackerrankUrl', type: 'url' },
            { label: 'Location', key: 'location', type: 'text' },
          ].map((f) => (
            <label key={f.key} className="block space-y-1.5">
              <span className="text-xs font-bold text-[#34406B] dark:text-[#C5D1F5]">{f.label}</span>
              <input
                type={f.type}
                value={user[f.key] ?? ''}
                onChange={(e) => onUpdateUser({ [f.key]: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-[#D4E0FA] dark:border-[#2B3D70] bg-[#F4F7FF] dark:bg-[#0D1429] text-sm font-medium text-[#1B2559] dark:text-white"
              />
            </label>
          ))}
        </div>

        <div className="space-y-2.5 pt-2 border-t border-[#ECF1FD] dark:border-[#233159]">
          <span className="text-xs font-bold text-[#34406B] dark:text-[#C5D1F5] block">Skills</span>
          <div className="flex flex-wrap gap-2">
            {user.skills.map((skill) => (
              <span
                key={skill}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EEF3FF] dark:bg-[#1E2E5E] text-xs font-bold text-[#2554E8] dark:text-[#92B4FF]"
              >
                <span>{skill}</span>
                <button
                  type="button"
                  onClick={() => onUpdateUser({ skills: user.skills.filter((s) => s !== skill) })}
                  className="hover:text-[#F96432]"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex items-center gap-2 max-w-sm pt-1">
            <input
              type="text"
              value={newSkill}
              onChange={(e) => setNewSkill(e.target.value)}
              placeholder="Add skill (e.g. Flexbox)"
              className="flex-1 h-9 px-3 rounded-xl border border-[#D4E0FA] dark:border-[#2B3D70] bg-[#F4F7FF] dark:bg-[#0D1429] text-xs font-medium text-[#1B2559] dark:text-white"
            />
            <button
              type="button"
              onClick={handleAddSkill}
              className="h-9 px-3 rounded-xl bg-[#2554E8] text-white text-xs font-bold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

export function MessagesView({ threads, onSelectThread, onSendMessage }) {
  const [activeId, setActiveId] = useState(threads[0]?.id ?? '');
  const [draft, setDraft] = useState('');
  const activeThread = threads.find((t) => t.id === activeId) ?? threads[0];

  return (
    <div className="space-y-5 pb-16">
      <div className="border-b border-[#DDE5FA] dark:border-[#24325B] pb-4">
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1B2559] dark:text-white">
          Blind Messages
        </h1>
        <p className="text-sm font-medium text-[#475586] dark:text-[#A8B7E3] mt-1">
          Employers message you by Blind ID until you choose to reveal your details.
        </p>
      </div>

      <div className="card-energetic grid grid-cols-1 lg:grid-cols-12 rounded-2xl overflow-hidden min-h-[420px]">
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#E5ECFC] dark:border-[#233159] divide-y divide-[#ECF1FD] dark:divide-[#233159]">
          {threads.map((t) => {
            const active = activeThread?.id === t.id;
            const lastMsg = t.messages[t.messages.length - 1];
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveId(t.id);
                  onSelectThread(t.id);
                }}
                className={`w-full text-left p-4 flex items-start gap-3 transition-colors ${
                  active ? 'bg-[#EEF3FF] dark:bg-[#1E2E5E]' : 'hover:bg-[#F4F7FF]'
                }`}
              >
                <CompanyMonogram code={t.companyCode} accent={t.companyAccent} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-extrabold text-[#1B2559] dark:text-white truncate">{t.sender}</p>
                    {t.unread && <span className="text-[10px] font-bold text-[#F96432]">NEW</span>}
                  </div>
                  <p className="text-xs font-medium text-[#5C6994] truncate">{t.company}</p>
                  <p className="text-xs text-[#34406B] dark:text-[#C5D1F5] truncate mt-1">{lastMsg?.text}</p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-8 flex flex-col">
          {activeThread && (
            <>
              <div className="px-5 py-4 border-b border-[#E5ECFC] dark:border-[#233159] flex items-center gap-3">
                <CompanyMonogram code={activeThread.companyCode} accent={activeThread.companyAccent} size="sm" />
                <div>
                  <p className="text-sm font-extrabold text-[#1B2559] dark:text-white">{activeThread.sender}</p>
                  <p className="text-xs font-semibold text-[#2554E8]">{activeThread.role}</p>
                </div>
              </div>
              <div className="flex-1 p-5 space-y-4 overflow-y-auto clean-scroll max-h-[300px]">
                {activeThread.messages.map((m) => (
                  <div key={m.id} className={`flex flex-col ${m.author === 'user' ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[85%] px-4 py-2.5 rounded-2xl text-sm font-medium ${
                        m.author === 'user'
                          ? 'bg-[#2554E8] text-white'
                          : 'bg-[#F4F7FF] dark:bg-[#1B284C] text-[#1B2559] dark:text-white'
                      }`}
                    >
                      {m.text}
                    </div>
                    <span className="text-[11px] text-[#5C6994] mt-1">{m.time}</span>
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!draft.trim()) return;
                  onSendMessage(activeThread.id, draft.trim());
                  setDraft('');
                }}
                className="p-4 border-t border-[#E5ECFC] dark:border-[#233159] flex gap-2"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a reply..."
                  className="flex-1 h-10 px-3.5 rounded-xl border border-[#D4E0FA] dark:border-[#2B3D70] bg-[#F4F7FF] dark:bg-[#0D1429] text-sm text-[#1B2559] dark:text-white"
                />
                <button type="submit" className="h-10 px-4 rounded-xl bg-[#2554E8] text-white text-sm font-bold inline-flex items-center gap-1.5">
                  <Send className="w-4 h-4" /> Send
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function SettingsView({
  user,
  darkMode,
  onToggleTheme,
  onUpdateUser,
  isSignedIn,
  onOpenAuth,
  onSignOut,
}) {
  return (
    <div className="space-y-6 pb-16 max-w-3xl">
      <div className="border-b border-[#DDE5FA] dark:border-[#24325B] pb-5">
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1B2559] dark:text-white">
          Settings &amp; Accessibility
        </h1>
        <p className="text-sm font-medium text-[#475586] dark:text-[#A8B7E3] mt-1">
          Manage appearance, slow-network data-light mode, and account preferences.
        </p>
      </div>

      <section className="card-energetic p-6 rounded-2xl divide-y divide-[#ECF1FD] dark:divide-[#233159]">
        <div className="pb-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-extrabold text-[#1B2559] dark:text-white">Appearance</p>
            <p className="text-xs font-medium text-[#5C6994]">Switch between crisp light and deep indigo dark mode.</p>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="px-4 py-2 rounded-xl bg-[#EEF3FF] text-[#2554E8] text-xs font-bold"
          >
            {darkMode ? 'Switch to light' : 'Switch to dark'}
          </button>
        </div>

        <div className="py-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-extrabold text-[#1B2559] dark:text-white">Low-data mode (Slow internet)</p>
            <p className="text-xs font-medium text-[#5C6994]">Always prioritize PDFs and text notes before videos.</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(user.lowDataMode)}
            onClick={() => onUpdateUser({ lowDataMode: !user.lowDataMode })}
            className={`w-11 h-6 rounded-full p-0.5 transition-colors ${user.lowDataMode ? 'bg-[#0EA874]' : 'bg-[#BAC8F5]'}`}
          >
            <span className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${user.lowDataMode ? 'translate-x-5' : 'translate-x-0'}`} />
          </button>
        </div>

        <div className="pt-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-extrabold text-[#1B2559] dark:text-white">Account session</p>
            <p className="text-xs font-medium text-[#5C6994]">{user.email}</p>
          </div>
          {isSignedIn ? (
            <button type="button" onClick={onSignOut} className="text-xs font-bold text-[#D94618] hover:underline">
              Sign out
            </button>
          ) : (
            <button type="button" onClick={onOpenAuth} className="text-xs font-bold text-[#2554E8] hover:underline">
              Sign in
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
