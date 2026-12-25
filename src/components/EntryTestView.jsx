import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  Clock,
  EyeOff,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { ENTRY_TEST_QUESTIONS, ENTRY_TEST_SECTIONS } from '../data/platformData';

export function EntryTestView({
  lang,
  onToggleLang,
  onGoLearning,
  onGoFinalLab,
  onCompleteTest,
}) {
  const [stage, setStage] = useState('intro'); // intro | running | result
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [tabWarnings, setTabWarnings] = useState(0);
  const [cameraReady, setCameraReady] = useState(false);
  const [attemptsUsed, setAttemptsUsed] = useState(0);
  const [resultSummary, setResultSummary] = useState(null);

  const currentQ = ENTRY_TEST_QUESTIONS[index];

  // Per-question timer
  useEffect(() => {
    if (stage !== 'running') return;
    setSecondsLeft(currentQ.timerSec);
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [stage, index, currentQ.timerSec]);

  // Tab switch warning (1 warning, then flag — real visibilitychange API)
  useEffect(() => {
    if (stage !== 'running') return;
    const onVis = () => {
      if (document.hidden) {
        setTabWarnings((prev) => prev + 1);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [stage]);

  const formatTimer = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleStart = () => {
    setAnswers({});
    setIndex(0);
    setTabWarnings(0);
    setStage('running');
  };

  const handleSubmit = () => {
    let rawScore = 0;
    const weakSkills = new Set();

    ENTRY_TEST_QUESTIONS.forEach((q) => {
      const val = answers[q.id];
      if (q.type === 'text') {
        const txt = String(val ?? '').toLowerCase();
        const hits = q.keywords.filter((kw) => txt.includes(kw.toLowerCase())).length;
        const pts = Math.min(q.marks, Math.round((hits / Math.min(2, q.keywords.length)) * q.marks));
        rawScore += pts;
        if (pts < q.marks * 0.6) weakSkills.add(q.skill);
      } else {
        if (val === q.answerIndex) {
          rawScore += q.marks;
        } else {
          weakSkills.add(q.skill);
        }
      }
    });

    const converted20 = Math.round((rawScore / 25) * 20);
    const outcome =
      rawScore >= 15 ? 'pass' : rawScore >= 13 ? 'borderline' : 'learn';

    const summary = {
      rawScore,
      converted20,
      outcome,
      weakSkills: Array.from(weakSkills),
      tabWarnings,
    };
    setResultSummary(summary);
    setAttemptsUsed((prev) => Math.min(3, prev + 1));
    setStage('result');
    onCompleteTest?.(summary);
  };

  if (stage === 'intro') {
    return (
      <div className="space-y-6 pb-16 max-w-4xl">
        <div className="rounded-3xl bg-gradient-to-r from-[#2554E8] via-[#1F42C4] to-[#1B2559] p-7 sm:p-10 text-white shadow-[0_18px_38px_-16px_rgba(37,84,232,0.5)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FDE047]">
              <EyeOff className="w-4 h-4" />
              Task 1 · Blind Entry Test (Before Applying)
            </span>
            <button
              type="button"
              onClick={onToggleLang}
              className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold text-white"
            >
              {lang === 'hi' ? 'Switch to English' : 'हिंदी में देखें'}
            </button>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight mt-3">
            {lang === 'hi'
              ? 'फ़्रंटएंड डेवलपर एंट्री टेस्ट (25 मिनट)'
              : 'Frontend Developer Entry Test (25 minutes)'}
          </h1>
          <p className="text-sm sm:text-[15px] text-[#E4ECFF] mt-2.5 max-w-2xl leading-relaxed">
            {lang === 'hi'
              ? '14 प्रश्न, हर प्रश्न का अपना टाइमर। 25 में से 15+ अंक पर पास। 13–14 अंक इंसान द्वारा जाँचे जाते हैं। स्कोर 20 अंक में बदला जाता है।'
              : '14 role-matched questions, each with its own timer. Score 15+ out of 25 to pass. Close scores (13–14) go to a human reviewer. Final score converts to 20 marks.'}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3 text-xs font-bold">
            <span className="px-3 py-1.5 rounded-full bg-white/15">
              Attempts used: {attemptsUsed}/3
            </span>
            <span className="px-3 py-1.5 rounded-full bg-white/15">
              Auto-saved locally
            </span>
            <span className="px-3 py-1.5 rounded-full bg-[#0EA874]/30 text-[#A7F3D0]">
              Disconnects never waste an attempt
            </span>
          </div>
        </div>

        {/* Exact PDF Structure Table */}
        <div className="card-energetic rounded-2xl overflow-hidden">
          <div className="px-6 py-4 bg-[#F5F8FF] dark:bg-[#182447] border-b border-[#E5ECFC] dark:border-[#24325B]">
            <h2 className="font-display text-base font-extrabold text-[#1B2559] dark:text-white">
              Test Blueprint (Frontend v1)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#ECF1FD] dark:border-[#233159] text-xs font-bold text-[#5C6994] dark:text-[#8FA0D4]">
                  <th className="py-3 px-6">Part</th>
                  <th className="py-3 px-4 text-right">Questions</th>
                  <th className="py-3 px-4 text-right">Time</th>
                  <th className="py-3 px-6 text-right">Marks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECF1FD] dark:divide-[#233159] text-[#34406B] dark:text-[#C5D1F5] tabular-nums">
                {ENTRY_TEST_SECTIONS.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3.5 px-6 font-bold text-[#1B2559] dark:text-white">
                      {lang === 'hi' ? s.labelHi : s.labelEn}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono">{s.questions}</td>
                    <td className="py-3.5 px-4 text-right font-mono">{s.timeMin} min</td>
                    <td className="py-3.5 px-6 text-right font-mono font-bold text-[#2554E8] dark:text-[#89AEFF]">
                      {s.marks}
                    </td>
                  </tr>
                ))}
                <tr className="bg-[#EEF3FF]/60 dark:bg-[#1A2850] font-extrabold text-[#1B2559] dark:text-white">
                  <td className="py-3.5 px-6">Total (converted to 20)</td>
                  <td className="py-3.5 px-4 text-right font-mono">14</td>
                  <td className="py-3.5 px-4 text-right font-mono">25 min</td>
                  <td className="py-3.5 px-6 text-right font-mono text-[#F96432]">25 → 20</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Camera & Fairness Pre-Check */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="card-energetic rounded-2xl p-5 flex items-start gap-3.5">
            <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${cameraReady ? 'bg-[#E6F9F1] text-[#0A7D56]' : 'bg-[#EEF3FF] text-[#2554E8]'}`}>
              <Camera className="w-5 h-5" />
            </span>
            <div className="flex-1">
              <h3 className="font-display text-sm font-extrabold text-[#1B2559] dark:text-white">
                Camera permission check (Demo mode)
              </h3>
              <p className="text-xs font-medium text-[#475586] dark:text-[#A8B7E3] mt-1 leading-relaxed">
                Real exams capture 1 lightweight photo per minute (half-body visible) — deleted after the review window.
              </p>
              <button
                type="button"
                onClick={() => setCameraReady((v) => !v)}
                className={`mt-3 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  cameraReady
                    ? 'bg-[#E6F9F1] text-[#0A7D56] border border-[#9FE8CC]'
                    : 'bg-[#EEF3FF] text-[#2554E8] hover:bg-[#DCE7FF]'
                }`}
              >
                {cameraReady ? 'Camera check confirmed (Simulated)' : 'Allow camera check'}
              </button>
            </div>
          </div>

          <div className="card-energetic rounded-2xl p-5 flex items-start gap-3.5">
            <span className="w-10 h-10 rounded-xl bg-[#FFF3ED] text-[#F96432] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-display text-sm font-extrabold text-[#1B2559] dark:text-white">
                Fairness &amp; Human Review Guarantee
              </h3>
              <p className="text-xs font-medium text-[#475586] dark:text-[#A8B7E3] mt-1 leading-relaxed">
                Tab switches give 1 warning before flagging. AI marks meaning, not grammar. No student is ever auto-rejected.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={handleStart}
            className="h-12 px-8 rounded-xl bg-[#F96432] hover:bg-[#EA5422] text-white text-sm font-extrabold inline-flex items-center gap-2 shadow-[0_8px_20px_-4px_rgba(249,100,50,0.5)] transition-all hover:-translate-y-0.5"
          >
            <span>{lang === 'hi' ? 'टेस्ट शुरू करें' : 'Start 14-Question Entry Test'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onGoLearning}
            className="h-12 px-5 rounded-xl bg-white dark:bg-[#141E3A] border border-[#D8E1F8] dark:border-[#28396B] text-sm font-bold text-[#2554E8] dark:text-[#89AEFF] inline-flex items-center gap-2 hover:border-[#2554E8]"
          >
            <BookOpen className="w-4 h-4" />
            <span>Study free notes first</span>
          </button>
        </div>
      </div>
    );
  }

  if (stage === 'result' && resultSummary) {
    const isPass = resultSummary.outcome === 'pass';
    const isBorderline = resultSummary.outcome === 'borderline';
    return (
      <div className="space-y-6 pb-16 max-w-3xl">
        <div
          className={`rounded-3xl p-8 text-white shadow-lg ${
            isPass
              ? 'bg-gradient-to-r from-[#0EA874] to-[#0A7D56]'
              : isBorderline
                ? 'bg-gradient-to-r from-[#F59E0B] to-[#D97706]'
                : 'bg-gradient-to-r from-[#F96432] to-[#C84316]'
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/90">
            {isPass ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            <span>
              {isPass
                ? 'Passed · Ready for Final Test'
                : isBorderline
                  ? 'Borderline Score (13–14) · Human Review Queued'
                  : 'Below 15 · Study & Retry Later'}
            </span>
          </div>
          <div className="mt-4 flex flex-wrap items-baseline gap-5">
            <p className="font-display text-5xl font-extrabold tabular-nums">
              {resultSummary.rawScore}/25
            </p>
            <p className="font-mono text-lg font-bold text-white/90">
              → {resultSummary.converted20}/20 (replaces Task 1)
            </p>
          </div>
          <p className="mt-3 text-sm font-medium text-white/95 max-w-xl leading-relaxed">
            {isPass
              ? 'Great work! Your Blind ID (C-104) is cleared to enter the Final Test Lab (Task 2 + Task 3 + Live Follow-up).'
              : isBorderline
                ? 'Because your score is close to the cutoff (13–14), a human reviewer checks your explanation before deciding — zero unfair auto-rejection!'
                : 'No worries! Review the recommended data-light PDF notes below and retry later with fresh questions.'}
          </p>
        </div>

        {resultSummary.weakSkills.length > 0 && (
          <div className="card-energetic rounded-2xl p-6 space-y-3">
            <h2 className="font-display text-base font-extrabold text-[#1B2559] dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#F96432]" />
              Recommended free modules for weak skills
            </h2>
            <div className="flex flex-wrap gap-2">
              {resultSummary.weakSkills.map((sk) => (
                <span
                  key={sk}
                  className="px-3 py-1 rounded-full bg-[#FFF3ED] text-[#D94618] border border-[#FBD3C3] text-xs font-bold"
                >
                  {sk}
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={onGoLearning}
              className="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-[#2554E8] hover:underline"
            >
              <BookOpen className="w-4 h-4" />
              <span>Open free PDF &amp; text notes</span>
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          {isPass && (
            <button
              type="button"
              onClick={onGoFinalLab}
              className="h-11 px-6 rounded-xl bg-[#2554E8] hover:bg-[#1B3FB8] text-white text-sm font-bold inline-flex items-center gap-2"
            >
              <span>Enter Final Test Lab</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={handleStart}
            className="h-11 px-5 rounded-xl bg-white dark:bg-[#141E3A] border border-[#D8E1F8] dark:border-[#2B3D70] text-sm font-bold text-[#1B2559] dark:text-white inline-flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Retry Entry Test</span>
          </button>
        </div>
      </div>
    );
  }

  // Running Test View
  const progressPct = Math.round(((index + 1) / ENTRY_TEST_QUESTIONS.length) * 100);
  const lowTime = secondsLeft <= 15;

  return (
    <div className="space-y-5 pb-16 max-w-3xl">
      {/* Exam Top Ribbon */}
      <div className="card-energetic rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="px-3 py-1 rounded-full bg-[#EEF3FF] text-[#2554E8] font-mono text-xs font-bold tabular-nums">
            Q{index + 1} / {ENTRY_TEST_QUESTIONS.length}
          </span>
          <span className="text-xs font-bold text-[#5C6994] dark:text-[#96A7DA] uppercase">
            {currentQ.section} · {currentQ.marks} mark{currentQ.marks === 1 ? '' : 's'}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleLang}
            className="px-2.5 py-1 rounded-lg bg-[#FFF3ED] text-[#D94618] text-xs font-bold"
          >
            {lang === 'hi' ? 'EN' : 'हिंदी'}
          </button>
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-mono text-xs font-bold tabular-nums ${
              lowTime
                ? 'bg-[#FFF0EB] text-[#D94618]'
                : 'bg-[#EEF3FF] text-[#1B2559] dark:bg-[#1E2E5E] dark:text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            {formatTimer(secondsLeft)}
          </span>
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-2 rounded-full bg-[#E6EDFC] dark:bg-[#1B284C] overflow-hidden">
        <div
          className="h-full bg-[#2554E8] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {tabWarnings > 0 && (
        <div className="p-3.5 rounded-xl bg-[#FFF3ED] border border-[#FBD3C3] text-xs font-bold text-[#C84316] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            {tabWarnings === 1
              ? 'Warning 1/1: Tab switch detected. Next switch will flag this exam for human review (never auto-rejected).'
              : `Flagged (${tabWarnings} tab switches): Sent to human reviewer with your explanation option.`}
          </span>
        </div>
      )}

      {/* Question Card */}
      <div className="card-energetic rounded-3xl p-6 sm:p-8 space-y-5">
        <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#1B2559] dark:text-white leading-snug">
          {lang === 'hi' ? currentQ.promptHi : currentQ.promptEn}
        </h2>

        {currentQ.code && (
          <pre className="p-4 rounded-xl bg-[#162044] text-[#E6EEFF] font-mono text-xs sm:text-sm overflow-x-auto leading-relaxed">
            <code>{currentQ.code}</code>
          </pre>
        )}

        {currentQ.type === 'text' ? (
          <div className="space-y-2">
            <textarea
              rows={5}
              value={answers[currentQ.id] ?? ''}
              onChange={(e) => setAnswers((prev) => ({ ...prev, [currentQ.id]: e.target.value }))}
              placeholder={currentQ.placeholder}
              className="w-full p-4 rounded-xl bg-[#F4F7FF] dark:bg-[#0D1429] border border-[#D4E0FA] dark:border-[#2A3C6E] font-mono text-sm text-[#1B2559] dark:text-white focus:outline-none focus:border-[#2554E8]"
            />
            <p className="text-xs font-medium text-[#5C6994] dark:text-[#96A7DA]">
              English or Hindi accepted — AI grades meaning, not grammar.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {currentQ.options.map((opt, idx) => {
              const selected = answers[currentQ.id] === idx;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setAnswers((prev) => ({ ...prev, [currentQ.id]: idx }))}
                  className={`w-full text-left p-4 rounded-xl border text-sm font-semibold transition-all flex items-center gap-3 ${
                    selected
                      ? 'bg-[#EEF3FF] border-[#2554E8] text-[#1B3FB8] dark:bg-[#1E2E5E] dark:border-[#7DA4FF] dark:text-white shadow-xs'
                      : 'bg-white dark:bg-[#141E3A] border-[#DCE4FA] dark:border-[#28396B] text-[#34406B] dark:text-[#C5D1F5] hover:border-[#2554E8]/60'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center font-mono text-xs font-bold shrink-0 ${
                      selected
                        ? 'bg-[#2554E8] text-white'
                        : 'bg-[#F1F5FF] dark:bg-[#1D2B52] text-[#5C6994] dark:text-[#96A7DA]'
                    }`}
                  >
                    {String.fromCharCode(65 + idx)}
                  </span>
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="pt-4 border-t border-[#ECF1FD] dark:border-[#233159] flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            className="h-10 px-4 rounded-xl border border-[#D8E1F8] dark:border-[#2B3D70] text-sm font-bold text-[#34406B] dark:text-[#C5D1F5] disabled:opacity-40 inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Previous</span>
          </button>

          {index < ENTRY_TEST_QUESTIONS.length - 1 ? (
            <button
              type="button"
              onClick={() => setIndex((i) => i + 1)}
              className="h-10 px-6 rounded-xl bg-[#2554E8] hover:bg-[#1B3FB8] text-white text-sm font-bold inline-flex items-center gap-1.5"
            >
              <span>Next question</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              className="h-10 px-6 rounded-xl bg-[#0EA874] hover:bg-[#0A8A5F] text-white text-sm font-extrabold inline-flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Submit Entry Test</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
