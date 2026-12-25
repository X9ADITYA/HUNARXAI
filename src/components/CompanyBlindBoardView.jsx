import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  PhoneCall,
  Scale,
  ShieldCheck,
  Unlock,
} from 'lucide-react';

export function CompanyBlindBoardView({
  candidates,
  acceptedIds,
  onCallCandidate,
  onGoReviewer,
}) {
  const [viewMode, setViewMode] = useState('compare'); // blind | compare | bias

  return (
    <div className="space-y-7 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DDE5FA] dark:border-[#24325B] pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0EA874]">
            <EyeOff className="w-4 h-4" />
            Company View · Blind Report (Zero College Tags Shown)
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1B2559] dark:text-white mt-1">
            Blind Shortlist &amp; Demo Comparison
          </h1>
          <p className="text-sm font-medium text-[#475586] dark:text-[#A8B7E3] mt-1">
            Made-up demo candidates (no real personal data). Personal details stay hidden until a student accepts an interview call.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-[#E8EEFC] dark:bg-[#1A2547] self-start">
          {[
            { id: 'compare', label: 'Simulation Compare' },
            { id: 'blind', label: 'Blind Reports' },
            { id: 'bias', label: 'Bias Check' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setViewMode(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                viewMode === tab.id
                  ? 'bg-[#0EA874] text-white shadow-xs'
                  : 'text-[#475586] hover:text-[#1B2559] dark:text-[#A4B3E0]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Side-by-Side Simulation: Blind vs Assumed Resume-Based */}
      {viewMode === 'compare' && (
        <div className="space-y-5">
          <div className="p-4 rounded-2xl bg-[#FEF8E8] dark:bg-[#332713] border border-[#F9DDA1] dark:border-[#6B5120] text-xs sm:text-[13px] font-semibold text-[#925807] dark:text-[#FCD34D] flex flex-wrap items-start gap-2.5">
            <Scale className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>Simulation — not a real hiring decision.</strong>{' '}
              Assumed rules for the resume-based list on the left: (1) Tier-1/famous college gets automatic top rank, (2) CGPA &ge; 8.5 cutoff pushes unranked/7.4 CGPA candidates to the bottom, (3) No practical frontend test score is seen.
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Assumed Resume-Based List */}
            <div className="card-energetic rounded-2xl overflow-hidden">
              <div className="px-6 py-4 bg-[#FFF3ED] dark:bg-[#33201C] border-b border-[#FBD3C3] dark:border-[#5D332B]">
                <h2 className="font-display text-base font-extrabold text-[#C84316] dark:text-[#FFA283]">
                  Assumed Resume-Based Shortlist (Simulation)
                </h2>
                <p className="text-xs font-medium text-[#8C3D21] dark:text-[#F4C4B4] mt-0.5">
                  Ranks by college brand &amp; CGPA assumption
                </p>
              </div>
              <div className="divide-y divide-[#ECF1FD] dark:divide-[#233159]">
                {[...candidates]
                  .sort((a, b) => a.resumeRank - b.resumeRank)
                  .map((c) => (
                    <div key={c.id} className="p-5 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5">
                        <span className="w-8 h-8 rounded-lg bg-[#FFF0EB] text-[#D94618] font-mono text-sm font-extrabold flex items-center justify-center">
                          #{c.resumeRank}
                        </span>
                        <div>
                          <p className="font-display text-sm font-extrabold text-[#1B2559] dark:text-white">
                            {c.demoTag} · {c.collegeTier}
                          </p>
                          <p className="text-xs font-medium text-[#5C6994] dark:text-[#96A7DA]">
                            CGPA assumption: {c.revealedIdentity.marks}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                          c.resumeRank === 1
                            ? 'bg-[#EEF3FF] text-[#2554E8]'
                            : 'bg-[#F4F7FF] text-[#5C6994]'
                        }`}
                      >
                        {c.resumeRank === 1 ? 'Shortlisted (bias)' : c.resumeRank === 3 ? 'Filtered out' : 'Waitlisted'}
                      </span>
                    </div>
                  ))}
              </div>
            </div>

            {/* Proof Over Pedigree Blind Shortlist */}
            <div className="card-energetic rounded-2xl overflow-hidden ring-2 ring-[#0EA874]/35">
              <div className="px-6 py-4 bg-[#E6F9F1] dark:bg-[#103028] border-b border-[#B2ECD4] dark:border-[#1E6350]">
                <h2 className="font-display text-base font-extrabold text-[#0A7D56] dark:text-[#4CE0AC]">
                  Proof Over Pedigree Blind Shortlist
                </h2>
                <p className="text-xs font-medium text-[#0E6A4B] dark:text-[#86EFAC] mt-0.5">
                  Name, college &amp; CGPA hidden · Ranked strictly by work
                </p>
              </div>
              <div className="divide-y divide-[#ECF1FD] dark:divide-[#233159]">
                {[...candidates]
                  .sort((a, b) => a.blindRank - b.blindRank)
                  .map((c) => {
                    const isFlagged = c.status === 'flagged_review';
                    const isShort = c.status === 'shortlisted';
                    return (
                      <div key={c.id} className="p-5 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5">
                          <span className="w-8 h-8 rounded-lg bg-[#E6F9F1] text-[#0A7D56] font-mono text-sm font-extrabold flex items-center justify-center">
                            #{c.blindRank}
                          </span>
                          <div>
                            <p className="font-display text-sm font-extrabold text-[#1B2559] dark:text-white">
                              Blind ID: <span className="font-mono text-[#2554E8] dark:text-[#89AEFF]">{c.id}</span> ({c.demoTag})
                            </p>
                            <p className="text-xs font-mono font-bold text-[#34406B] dark:text-[#C5D1F5] tabular-nums">
                              Work Score: {c.scores.total100}/100 · Resume pts: {c.scores.resumePoints20}/20
                            </p>
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap ${
                            isShort
                              ? 'bg-[#E6F9F1] text-[#0A7D56]'
                              : isFlagged
                                ? 'bg-[#FFF3ED] text-[#D94618]'
                                : 'bg-[#F4F7FF] text-[#5C6994]'
                          }`}
                        >
                          {isShort ? 'Shortlisted ✓' : isFlagged ? 'Human Review' : 'Not shortlisted'}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>

          <div className="card-energetic rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm font-semibold text-[#34406B] dark:text-[#C5D1F5] max-w-2xl">
              <strong className="text-[#2554E8]">Key Rank Flip:</strong> Candidate A (<span className="font-mono font-bold">C-104</span>, unranked college) jumps from <strong>#3 Filtered Out → #1 Shortlisted (91/100)</strong>, while Candidate B (<span className="font-mono font-bold">C-109</span>, famous college) moves from <strong>#1 → #3 (52/100)</strong>. Candidate C (<span className="font-mono font-bold">C-117</span>) is <strong>never auto-rejected</strong> — held for human review.
            </p>
            <button
              type="button"
              onClick={onGoReviewer}
              className="px-4 py-2 rounded-xl bg-[#F96432] hover:bg-[#EA5422] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>Inspect C-117 in Reviewer Queue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Blind Candidate Cards with Identity Lock/Reveal */}
      {(viewMode === 'blind' || viewMode === 'compare') && (
        <div className="space-y-4">
          <h2 className="font-display text-lg font-extrabold text-[#1B2559] dark:text-white">
            Anonymous Candidate Work Reports
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {candidates.map((c) => {
              const revealed = acceptedIds.includes(c.id);
              const isFlagged = c.status === 'flagged_review';
              const isShort = c.status === 'shortlisted';
              return (
                <article
                  key={c.id}
                  className="card-energetic rounded-2xl p-5 flex flex-col gap-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-base font-extrabold text-[#2554E8] dark:text-[#89AEFF]">
                        {c.id}
                      </span>
                      <p className="text-xs font-bold text-[#5C6994] dark:text-[#96A7DA]">
                        {c.demoTag} · {c.language}
                      </p>
                    </div>
                    <span className="font-display text-2xl font-extrabold text-[#1B2559] dark:text-white tabular-nums">
                      {c.scores.total100}<span className="text-xs font-bold text-[#5C6994]">/100</span>
                    </span>
                  </div>

                  {/* Hidden vs Revealed Identity Box */}
                  <div
                    className={`p-3 rounded-xl text-xs space-y-1 border ${
                      revealed
                        ? 'bg-[#E6F9F1] border-[#9FE8CC] text-[#0A7D56]'
                        : 'bg-[#F4F7FF] dark:bg-[#0D1429] border-[#DCE4FA] dark:border-[#263868] text-[#475586] dark:text-[#A8B7E3]'
                    }`}
                  >
                    {revealed ? (
                      <>
                        <p className="font-extrabold flex items-center gap-1.5">
                          <Unlock className="w-3.5 h-3.5" /> Identity Unlocked (Student Accepted)
                        </p>
                        <p className="font-bold text-[#1B2559]">{c.revealedIdentity.name}</p>
                        <p>{c.revealedIdentity.college}</p>
                        <p className="font-mono">{c.revealedIdentity.email}</p>
                      </>
                    ) : (
                      <>
                        <p className="font-extrabold flex items-center gap-1.5 text-[#1B2559] dark:text-white">
                          <Lock className="w-3.5 h-3.5 text-[#2554E8]" /> Identity Hidden
                        </p>
                        <p>Name, college, CGPA, GitHub &amp; links hidden until student accepts interview call.</p>
                      </>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                    <div className="p-2 rounded-lg bg-[#F8FAFF] dark:bg-[#192547]">
                      <span className="text-[#5C6994] block text-[10px]">Entry (20)</span>
                      <strong className="text-[#1B2559] dark:text-white">{c.scores.entryConverted20}/20</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-[#F8FAFF] dark:bg-[#192547]">
                      <span className="text-[#5C6994] block text-[10px]">Real Task (40)</span>
                      <strong className="text-[#1B2559] dark:text-white">{c.scores.task2Real40}/40</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-[#F8FAFF] dark:bg-[#192547]">
                      <span className="text-[#5C6994] block text-[10px]">AI Task (30)</span>
                      <strong className="text-[#1B2559] dark:text-white">{c.scores.task3AI30}/30</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-[#F8FAFF] dark:bg-[#192547]">
                      <span className="text-[#5C6994] block text-[10px]">Follow-up (10)</span>
                      <strong className="text-[#1B2559] dark:text-white">{c.scores.followUp10}/10</strong>
                    </div>
                  </div>

                  <p className="text-xs font-medium text-[#34406B] dark:text-[#C5D1F5] leading-relaxed">
                    {c.reasonToShortlist}
                  </p>

                  {isFlagged && (
                    <div className="p-2.5 rounded-lg bg-[#FFF3ED] text-[#C84316] text-[11px] font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{c.flags.length} integrity signals — pending human review</span>
                    </div>
                  )}

                  <div className="mt-auto pt-3 border-t border-[#ECF1FD] dark:border-[#233159]">
                    {isShort && !revealed && (
                      <button
                        type="button"
                        onClick={() => onCallCandidate(c.id)}
                        className="w-full h-10 rounded-xl bg-[#2554E8] hover:bg-[#1B3FB8] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        <span>Call ID {c.id} for Interview</span>
                      </button>
                    )}
                    {revealed && (
                      <span className="w-full h-10 rounded-xl bg-[#E6F9F1] text-[#0A7D56] text-xs font-extrabold inline-flex items-center justify-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" /> Ready to Interview
                      </span>
                    )}
                    {isFlagged && (
                      <button
                        type="button"
                        onClick={onGoReviewer}
                        className="w-full h-10 rounded-xl bg-[#FFF3ED] hover:bg-[#FFE3D5] text-[#D94618] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" /> Open Reviewer Queue
                      </button>
                    )}
                    {!isShort && !isFlagged && (
                      <p className="text-[11px] font-semibold text-[#5C6994] text-center">
                        Written feedback sent automatically
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Bonus: Simple Bias Check */}
      {viewMode === 'bias' && (
        <div className="card-energetic rounded-2xl p-6 space-y-5 max-w-3xl">
          <div className="flex items-center gap-2.5">
            <BarChart3 className="w-5 h-5 text-[#2554E8]" />
            <h2 className="font-display text-lg font-extrabold text-[#1B2559] dark:text-white">
              Simple Scoring Bias Check (Simulated Cohort)
            </h2>
          </div>
          <p className="text-sm font-medium text-[#475586] dark:text-[#A8B7E3]">
            Monitors whether blind practical scores vary unfairly by college tier or exam language (English vs हिंदी).
          </p>
          <div className="space-y-4">
            {[
              { label: 'Unranked / Tier-3 Colleges (avg)', score: 79, color: 'bg-[#0EA874]' },
              { label: 'Tier-2 Colleges (avg)', score: 76, color: 'bg-[#2554E8]' },
              { label: 'Tier-1 Famous Colleges (avg)', score: 74, color: 'bg-[#7C3AED]' },
              { label: 'Hindi / Hinglish Responses (avg)', score: 77, color: 'bg-[#F96432]' },
              { label: 'English Responses (avg)', score: 78, color: 'bg-[#0EA874]' },
            ].map((row) => (
              <div key={row.label} className="space-y-1.5">
                <div className="flex justify-between text-xs font-bold">
                  <span className="text-[#1B2559] dark:text-white">{row.label}</span>
                  <span className="font-mono text-[#2554E8] dark:text-[#89AEFF] tabular-nums">{row.score}/100</span>
                </div>
                <div className="h-2.5 rounded-full bg-[#EEF3FF] dark:bg-[#1B284C] overflow-hidden">
                  <div className={`h-full rounded-full ${row.color}`} style={{ width: `${row.score}%` }} />
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs font-bold text-[#0A7D56] bg-[#E6F9F1] px-4 py-3 rounded-xl inline-flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            Language &amp; college-tier spread stays within ±5 points — no pedigree inflation detected.
          </p>
        </div>
      )}
    </div>
  );
}

export function CompanyConfigView({ onShowToast }) {
  const [entryTestOn, setEntryTestOn] = useState(true);
  const [passMark, setPassMark] = useState(15);
  const [stages, setStages] = useState(3);
  const [taskApproved, setTaskApproved] = useState(true);

  return (
    <div className="space-y-6 pb-16 max-w-3xl">
      <div className="border-b border-[#DDE5FA] dark:border-[#24325B] pb-5">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1B2559] dark:text-white">
          Role &amp; Test Setup (Frontend Developer v1)
        </h1>
        <p className="text-sm font-medium text-[#475586] dark:text-[#A8B7E3] mt-1">
          Companies control whether the entry test is on, set the pass mark, choose 1–4 stages, and approve every AI-written task.
        </p>
      </div>

      <div className="card-energetic rounded-2xl p-6 space-y-6">
        <div className="flex items-center justify-between gap-4 pb-5 border-b border-[#ECF1FD] dark:border-[#233159]">
          <div>
            <p className="font-display text-base font-extrabold text-[#1B2559] dark:text-white">
              Entry test before applying (25 min · 14 Qs)
            </p>
            <p className="text-xs font-medium text-[#5C6994] dark:text-[#96A7DA] mt-1">
              {entryTestOn
                ? 'ON — Entry test converts 25→20 marks and replaces Task 1 (total 100).'
                : 'OFF — Candidates go straight to real tasks; remaining 80 marks scale fairly to 100.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={entryTestOn}
            onClick={() => setEntryTestOn((v) => !v)}
            className={`w-12 h-7 rounded-full p-0.5 transition-colors shrink-0 ${entryTestOn ? 'bg-[#0EA874]' : 'bg-[#BAC8F5]'}`}
          >
            <span className={`block w-6 h-6 rounded-full bg-white shadow transition-transform ${entryTestOn ? 'translate-x-5' : 'translate-x-0'}`} />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <label className="space-y-2 block">
            <span className="text-xs font-bold text-[#34406B] dark:text-[#C5D1F5]">
              Entry test pass mark (out of 25): <strong className="text-[#2554E8] font-mono">{passMark}</strong>
            </span>
            <input
              type="range"
              min={10}
              max={20}
              value={passMark}
              disabled={!entryTestOn}
              onChange={(e) => setPassMark(Number(e.target.value))}
              className="w-full accent-[#2554E8]"
            />
            <span className="text-[11px] font-medium text-[#5C6994]">
              Scores {passMark - 2}–{passMark - 1} go automatically to human review.
            </span>
          </label>

          <label className="space-y-2 block">
            <span className="text-xs font-bold text-[#34406B] dark:text-[#C5D1F5]">
              Final test stages (1–4): <strong className="text-[#2554E8] font-mono">{stages}</strong>
            </span>
            <input
              type="range"
              min={1}
              max={4}
              value={stages}
              onChange={(e) => setStages(Number(e.target.value))}
              className="w-full accent-[#F96432]"
            />
            <span className="text-[11px] font-medium text-[#5C6994]">
              Includes at least one real coding task even if Entry Test is OFF.
            </span>
          </label>
        </div>

        <div className="p-4 rounded-xl bg-[#EEF3FF] dark:bg-[#19274D] flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-[#1B3FB8] dark:text-[#92B4FF]">
              AI-Written Task Approval Required
            </p>
            <p className="text-xs text-[#3E4B7C] dark:text-[#B8C6EE] mt-0.5">
              Task 2: Navbar wrap + blue dashboard · Task 3: Customer search with AI helper
            </p>
          </div>
          <button
            type="button"
            onClick={() => setTaskApproved((v) => !v)}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap ${
              taskApproved ? 'bg-[#0EA874] text-white' : 'bg-white text-[#2554E8] border border-[#2554E8]'
            }`}
          >
            {taskApproved ? 'Approved ✓' : 'Approve Tasks'}
          </button>
        </div>

        <button
          type="button"
          onClick={() => onShowToast('Blind role configuration saved!')}
          className="h-11 px-6 rounded-xl bg-[#2554E8] hover:bg-[#1B3FB8] text-white text-sm font-bold"
        >
          Save Role Configuration
        </button>
      </div>
    </div>
  );
}
