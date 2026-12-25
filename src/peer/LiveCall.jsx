import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mic, MicOff, Video, VideoOff } from 'lucide-react';
import { card, secondary } from '../hiring/common';
import { useServerNow, warning, withStudent } from './PeerShell';
import { callNote, clock, instructionKey, isSilent, msLeft, recordingOf } from './logic';
import { TEXT } from './text';

export default function LiveCall({ view, control, lang, noSound = false }) {
  const t = TEXT[lang];
  const navigate = useNavigate();
  const { phase, partner, question, card: challenge, phaseCount } = view.room;
  const { call, muted } = view;
  const now = useServerNow(view.offset);
  const left = msLeft(phase.endsAt, now);
  const silent = isSilent(phase);
  const remote = useRef(null);
  const own = useRef(null);

  useEffect(() => {
    if (remote.current && remote.current.srcObject !== (call?.remote ?? null)) remote.current.srcObject = call?.remote ?? null;
  }, [call?.remote]);
  useEffect(() => {
    if (own.current) own.current.srcObject = view.camera && new MediaStream([view.camera]);
  }, [view.camera]);

  const note = callNote(call?.state, performance.now() - (call?.since ?? 0), partner?.online ?? false);
  const recording = recordingOf({ ...view.recording, muted });
  const forMe = phase.kind === 'answer' || phase.youTeach;
  const leave = () => { if (window.confirm(t.leaveSure)) navigate(withStudent('/student/peer')); };

  return (
    <div className="space-y-3">
      <header className="sticky top-0 z-10 space-y-2 bg-[#F4F7FF] py-2 text-[#1B2559]">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-bold">{t.round(phase.round, phase.rounds)} · {t.step(phase.index + 1, phaseCount)} · {t.phases[phase.kind]}</p>
          <p className="text-right text-sm">{t.timeLeft}{' '}
            <b role="timer" className={`font-mono text-2xl ${left < 10_000 ? 'text-[#D94618]' : ''}`}>{clock(left)}</b>
          </p>
        </div>
        <div role="progressbar" aria-label={t.step(phase.index + 1, phaseCount)} aria-valuemin={0} aria-valuemax={phaseCount} aria-valuenow={phase.index + 1} className="flex gap-1">
          {Array.from({ length: phaseCount }, (_, n) => <span key={n} className={`h-1.5 flex-1 rounded ${n <= phase.index ? 'bg-[#2554E8]' : 'bg-[#DDE5FA]'}`} />)}
        </div>
        <p aria-live="assertive" className="font-display text-lg font-extrabold">{t.instructions[instructionKey(phase)]}</p>
      </header>

      {question && (
        <section aria-live="polite" className="rounded-2xl border-2 border-[#2554E8] bg-[#EBF1FF] p-4 text-[#1B2559]">
          <h2 className="text-sm font-bold text-[#1B3FB8]">{forMe ? t.questionYou : t.questionPartner}</h2>
          <p className="text-xl font-extrabold">{question[lang]}</p>
        </section>
      )}
      {silent && <p className="text-sm font-bold">{t.callOff}</p>}
      {view.micLost && <p role="alert" className={warning}>{t.micLost}</p>}
      {muted && !view.micLost && <p role="alert" className={warning}>{t.mutedNote}</p>}

      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <section className="space-y-2">
          <div className="relative overflow-hidden rounded-2xl bg-[#0D1429] text-white">
            <video ref={remote} autoPlay playsInline muted={silent || noSound} aria-label={t.partner} className={`aspect-video w-full object-contain ${call?.partner.camera ? '' : 'opacity-0'}`} />
            {!note && !call?.partner.camera && <p className="absolute inset-0 grid place-items-center p-4 text-center">{t.partnerCameraOff}</p>}
            {note && <p role="status" className="absolute inset-0 grid place-items-center bg-[#0D1429]/80 p-4 pb-20 text-center text-sm font-bold sm:text-base">{t.notes[note]}{recording && note !== 'connecting' && ` ${t.stillRecording[recording]}`}</p>}
            <p className="absolute left-2 top-2 rounded bg-black/60 px-2 py-1 text-xs font-bold">
              {t.partner} {partner?.candidateCode}{call?.partner.muted && ` · ${t.partnerMuted}`}
            </p>
            {view.camera && <video ref={own} autoPlay muted playsInline aria-label={t.you} className="absolute bottom-2 right-2 w-1/4 max-w-40 -scale-x-100 rounded-lg border border-white/60 bg-black" />}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" aria-pressed={muted} onClick={() => control.setMuted(!muted)} className={`${secondary} inline-flex items-center gap-2 ${muted ? 'bg-[#FFE9E2]' : 'bg-white'}`}>
              {muted ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}{muted ? t.unmute : t.mute}
            </button>
            <button type="button" onClick={() => control.setCamera(!view.camera)} className={`${secondary} inline-flex items-center gap-2 bg-white`}>
              {view.camera ? <Video className="h-4 w-4" aria-hidden="true" /> : <VideoOff className="h-4 w-4" aria-hidden="true" />}{view.camera ? t.cameraOff : t.cameraOn}
            </button>
            <button type="button" onClick={leave} className="ml-auto min-h-11 text-sm underline">{t.leaveTest}</button>
          </div>
          {view.cameraProblem && <p role="alert" className={warning}>{t.cameraBlocked}</p>}
          {recording && (
            <p className="flex items-center gap-2 text-sm"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[#D94618]" />{t.recording[recording]}</p>
          )}
        </section>

        {challenge && (
          <section className={`${card} min-w-0 space-y-2 self-start`}>
            <p className="text-sm font-bold text-[#2554E8]">{challenge.subject[lang]}</p>
            <h2 className="text-lg font-extrabold">{challenge.title[lang]}</h2>
            {challenge.task[lang] && <p className="whitespace-pre-line">{challenge.task[lang]}</p>}
            {challenge.code && <pre tabIndex={0} className="max-h-96 overflow-auto rounded-xl bg-[#0D1429] p-3 font-mono text-sm text-[#E8EDFF]"><code>{challenge.code}</code></pre>}
          </section>
        )}
      </div>
      {view.uploads.lost > 0 && <p role="alert" className={warning}>{t.lost(view.uploads.lost)}</p>}
    </div>
  );
}
