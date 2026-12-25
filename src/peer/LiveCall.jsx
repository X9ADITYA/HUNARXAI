import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mic, MicOff, Video, VideoOff } from 'lucide-react';
import { card, primary, secondary } from '../hiring/common';
import Board from './SharedBoard';
import Moderator from './Moderator';
import { useServerNow, warning, withStudent } from './PeerShell';
import { isShared } from './board';
import { callNote, clock, isSilent, mayGoOn, msLeft, recordingOf } from './logic';
import { TEXT } from './text';

export default function LiveCall({ view, control, lang, noSound = false }) {
  const t = TEXT[lang];
  const navigate = useNavigate();
  const { phase, partner, question, card: challenge, phaseCount, me, roomCode } = view.room;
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
  const { marks, pointers } = useSyncExternalStore(control.board.subscribe, control.board.get);
  const shared = isShared(phase);
  const mySlot = phase.youTeach ? 0 : 1;
  const goOn = (end) => control.goOn(end).catch((error) => console.error('Not moved on:', error.message));
  const end = () => { if (window.confirm(t.endSure)) goOn(true); };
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
      </header>
      {silent && <p className="text-sm font-bold">{t.callOff}</p>}
      {view.micLost && <p role="alert" className={warning}>{t.micLost}</p>}
      {muted && !view.micLost && <p role="alert" className={warning}>{t.mutedNote}</p>}

      <div className="grid items-start gap-4 lg:grid-cols-[3fr_2fr]">
        <div className="min-w-0 space-y-4">
        {challenge && (
          <section aria-label={shared ? t.board : undefined} className={`${card} min-w-0 space-y-3 self-start`}>
            <Board card={challenge} lang={lang} marks={marks}
              pointers={pointers.map((p) => ({ ...p, name: p.slot === mySlot ? '' : t.partner })).filter((p) => p.name)}
              {...(shared && { onMove: control.board.move, onAway: control.board.away, onMark: control.board.mark })} />
            {shared && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <p>{t.boardHint}</p>
                {marks.some((m) => m.slot === mySlot) && <button type="button" onClick={control.board.clear} className="min-h-11 font-bold underline">{t.clearMarks}</button>}
              </div>
            )}
          </section>
        )}
        <section className="grid gap-3 sm:grid-cols-[minmax(0,20rem)_1fr]">
          <div className="relative overflow-hidden rounded-2xl bg-[#0D1429] text-white">
            <video ref={remote} autoPlay playsInline muted={silent || noSound} aria-label={t.partner} className={`aspect-video w-full object-contain ${call?.partner.camera ? '' : 'opacity-0'}`} />
            {!note && !call?.partner.camera && <p className="absolute inset-0 grid place-items-center p-4 text-center">{t.partnerCameraOff}</p>}
            {note && <p role="status" className="absolute inset-0 grid place-items-center bg-[#0D1429]/80 p-4 pb-20 text-center text-sm font-bold sm:text-base">{t.notes[note]}{recording && note !== 'connecting' && ` ${t.stillRecording[recording]}`}</p>}
            <p className="absolute left-2 top-2 rounded bg-black/60 px-2 py-1 text-xs font-bold">
              {t.partner} {partner?.candidateCode}{call?.partner.muted && ` · ${t.partnerMuted}`}
            </p>
            {view.camera && <video ref={own} autoPlay muted playsInline aria-label={t.you} className="absolute bottom-2 right-2 w-1/4 max-w-40 -scale-x-100 rounded-lg border border-white/60 bg-black" />}
          </div>
          <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" aria-pressed={muted} onClick={() => control.setMuted(!muted)} className={`${secondary} inline-flex items-center gap-2 ${muted ? 'bg-[#FFE9E2]' : 'bg-white'}`}>
              {muted ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}{muted ? t.unmute : t.mute}
            </button>
            <button type="button" onClick={() => control.setCamera(!view.camera)} className={`${secondary} inline-flex items-center gap-2 bg-white`}>
              {view.camera ? <Video className="h-4 w-4" aria-hidden="true" /> : <VideoOff className="h-4 w-4" aria-hidden="true" />}{view.camera ? t.cameraOff : t.cameraOn}
            </button>
            <span className="flex gap-4">
              {roomCode && <button type="button" onClick={end} className="min-h-11 text-sm underline">{t.endAll}</button>}
              <button type="button" onClick={leave} className="min-h-11 text-sm underline">{t.leaveTest}</button>
            </span>
          </div>
          {view.cameraProblem && <p role="alert" className={warning}>{t.cameraBlocked}</p>}
          {recording && (
            <p className="flex items-center gap-2 text-sm"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[#D94618]" />{t.recording[recording]}</p>
          )}
          </div>
        </section>
        </div>
          <Moderator phase={phase} question={question} lang={lang} left={left} quietMs={view.quietMs} now={now}>
            {roomCode && mayGoOn(phase) && (phase.ready.includes(me.slot)
              ? <p role="status" className="text-sm font-bold">{t.goOnAsked}</p>
              : <button type="button" onClick={() => goOn(false)} className={`${primary} w-full`}>{t.goOn}</button>)}
            {roomCode && phase.ready.includes(partner?.slot) && !phase.ready.includes(me.slot) && <p role="status" className="text-sm font-bold">{t.partnerReady}</p>}
          </Moderator>
      </div>
      {view.uploads.lost > 0 && <p role="alert" className={warning}>{t.lost(view.uploads.lost)}</p>}
    </div>
  );
}
