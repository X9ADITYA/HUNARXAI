import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { BORDERLINE_ENTRY_CASES } from '../data/platformData';

export function ReviewerQueueView({ flaggedCandidate, onShowToast }) {
  const [flagDecision, setFlagDecision] = useState('pending'); // pending | clear | live_edit | hold
  const [borderlineCases, setBorderlineCases] = useState(BORDERLINE_ENTRY_CASES);

  const decideBorderline = (id, decision) => {
    setBorderlineCases((prev) =>
      prev.map((c) => (c.id === id ? { ...c, decision } : c))
    );
    onShowToast(
      decision === 'pass'
        ? `${id} approved to pass (15/25)`
        : `${id} routed to free learning modules`
    );
  };

  return (
    <div className="space-y-8 pb-16 max-w-4xl">
      <div className="border-b border-[#DDE5FA] dark:border-[#24325B] pb-5">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F96432]">
          <ShieldAlert className="w-4 h-4" />
          Human-in-the-Loop Integrity &amp; Fairness Queue
        </span>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1B2559] dark:text-white mt-1">
          Reviewer Queue
        </h1>
        <p className="text-sm font-medium text-[#475586] dark:text-[#A8B7E3] mt-1">
          Every flagged integrity signal and borderline entry test (13–14/25) is reviewed by a person — no student is ever rejected automatically.
        </p>
      </div>

      {/* Flagged Demo Candidate C (C-117) */}
      <section className="card-energetic rounded-2xl overflow-hidden">
        <div className="px-6 py-4 bg-[#FFF3ED] dark:bg-[#33201C] border-b border-[#FBD3C3] dark:border-[#5D332B] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-extrabold text-[#C84316] dark:text-[#FFA283]">
              Flagged Integrity Case · Blind ID: {flaggedCandidate.id} (Candidate C)
            </h2>
            <p className="text-xs font-medium text-[#8C3D21] dark:text-[#F4C4B4]">
              Score: {flaggedCandidate.scores.total100}/100 · Language: {flaggedCandidate.language}
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-white text-[#D94618] text-xs font-extrabold border border-[#FBD3C3]">
            {flagDecision === 'pending'
              ? 'Needs Decision'
              : flagDecision === 'clear'
                ? 'Cleared by Human ✓'
                : flagDecision === 'live_edit'
                  ? 'Live Code Edit Requested'
                  : 'Held for Second Review'}
          </span>
        </div>

        <div className="p-6 space-y-5">
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#5C6994]">
              Automated signals (Signals only — NOT proof)
            </h3>
            {flaggedCandidate.flags.map((fl) => (
              <div
                key={fl.id}
                className="p-3.5 rounded-xl bg-[#F8FAFF] dark:bg-[#192547] border border-[#DCE4FA] dark:border-[#28396B] flex flex-wrap items-start justify-between gap-2"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      fl.severity === 'high' ? 'text-[#D94618]' : fl.severity === 'medium' ? 'text-[#F59E0B]' : 'text-[#2554E8]'
                    }`}
                  />
                  <div>
                    <p className="text-sm font-bold text-[#1B2559] dark:text-white">{fl.type}</p>
                    <p className="text-xs font-medium text-[#475586] dark:text-[#A8B7E3]">{fl.detail}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-[#5C6994]">
                  <Clock className="w-3 h-3" /> {fl.time}
                </span>
              </div>
            ))}
          </div>

          <div className="p-4 rounded-xl bg-[#EEF3FF] dark:bg-[#19274D] space-y-1">
            <p className="text-xs font-bold text-[#1B3FB8] dark:text-[#92B4FF]">
              Candidate&apos;s own explanation (Always heard before deciding)
            </p>
            <p className="text-sm font-medium text-[#1B2559] dark:text-white italic">
              &ldquo;{flaggedCandidate.studentExplanation}&rdquo;
            </p>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setFlagDecision('clear');
                onShowToast('C-117 cleared — score restored to shortlist review');
              }}
              className="h-10 px-4 rounded-xl bg-[#0EA874] hover:bg-[#0A8A5F] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" /> Clear Flag
            </button>
            <button
              type="button"
              onClick={() => {
                setFlagDecision('live_edit');
                onShowToast('Requested quick live code edit from C-117');
              }}
              className="h-10 px-4 rounded-xl bg-[#2554E8] hover:bg-[#1B3FB8] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <UserCheck className="w-4 h-4" /> Request Live Code Edit
            </button>
            <button
              type="button"
              onClick={() => {
                setFlagDecision('hold');
                onShowToast('Held for second reviewer opinion');
              }}
              className="h-10 px-4 rounded-xl bg-[#F4F7FF] dark:bg-[#1C2A50] border border-[#D4E0FA] text-xs font-bold text-[#34406B] dark:text-[#C5D1F5]"
            >
              Second Opinion Hold
            </button>
          </div>
        </div>
      </section>

      {/* Borderline Entry Test Queue (13–14 / 25) */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-extrabold text-[#1B2559] dark:text-white">
          Borderline Entry Test Appeals (Scores 13–14 / 25)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {borderlineCases.map((bc) => (
            <article key={bc.id} className="card-energetic rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-extrabold text-[#2554E8] dark:text-[#89AEFF]">
                  {bc.id}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#FEF8E8] text-[#B45309] font-mono text-xs font-bold">
                  {bc.score25}/25 · {bc.language}
                </span>
              </div>
              <p className="text-xs font-semibold text-[#5C6994] dark:text-[#96A7DA]">{bc.aiNote}</p>
              <div className="p-3 rounded-xl bg-[#F4F7FF] dark:bg-[#0D1429] text-xs font-medium text-[#1B2559] dark:text-white">
                &ldquo;{bc.studentAnswer}&rdquo;
              </div>

              {bc.decision === 'pending' ? (
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => decideBorderline(bc.id, 'pass')}
                    className="flex-1 h-9 rounded-lg bg-[#0EA874] text-white text-xs font-bold inline-flex items-center justify-center gap-1"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" /> Approve Pass
                  </button>
                  <button
                    type="button"
                    onClick={() => decideBorderline(bc.id, 'learn')}
                    className="flex-1 h-9 rounded-lg bg-[#EEF3FF] text-[#2554E8] text-xs font-bold inline-flex items-center justify-center gap-1"
                  >
                    <BookOpen className="w-3.5 h-3.5" /> Send Modules
                  </button>
                </div>
              ) : (
                <p className="text-xs font-extrabold text-[#0A7D56] bg-[#E6F9F1] px-3 py-2 rounded-lg text-center">
                  {bc.decision === 'pass' ? 'Approved to Pass (15/25) ✓' : 'Sent Learning Modules ✓'}
                </p>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
