// The AI moderator: says whose turn it is, asks its question, keeps time and speaks up when it hears nothing.
import { useEffect, useState } from 'react';
import { Bot, Volume2, VolumeX } from 'lucide-react';
import { audioName, preload, speak, stopSpeaking } from '../test-lab/voice';
import lines from './moderator.json';
import { instructionKey, nudgeOf } from './logic';
import { TEXT } from './text';

const FRESH_MS = 4000; // after a reload in the middle of a step it does not start talking
const recorded = async (text, lang) => {
  const reply = await fetch(`${import.meta.env.BASE_URL}audio/${await audioName(lang, text)}`, { method: 'HEAD' }).catch(() => null);
  return Boolean(reply?.ok && reply.headers.get('content-type')?.startsWith('audio/'));
};

export default function Moderator({ phase, question, lang, left, quietMs, now, children }) {
  const t = TEXT[lang];
  const [sound, setSound] = useState(true);
  const [talking, setTalking] = useState(false);
  const key = instructionKey(phase);
  const forMe = phase.kind === 'answer' || phase.youTeach;
  const nudge = nudgeOf(phase, left, quietMs);

  useEffect(() => { Object.values(lines).forEach((line) => preload(line[lang], lang)); }, [lang]);

  useEffect(() => {
    if (!sound || now - Date.parse(phase.startsAt) > FRESH_MS) return undefined;
    let active = true;
    (async () => {
      setTalking(true);
      await speak(lines[key][lang], lang);
      const ask = question && forMe && question[lang];
      if (active && ask && await recorded(ask, lang) && active) await speak(ask, lang);
      if (active) setTalking(false);
    })();
    return () => { active = false; stopSpeaking(); setTalking(false); };
    // Once for each step.
  }, [phase.index, sound]);

  return (
    <section aria-label={t.moderator} className="space-y-2 rounded-2xl border-2 border-[#2554E8] bg-[#EBF1FF] p-3 text-[#1B2559]">
      <div className="flex items-center gap-3">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#2554E8] text-white ${talking ? 'animate-pulse ring-4 ring-[#2554E8]/30' : ''}`}><Bot aria-hidden="true" /></span>
        <p className="min-w-0 flex-1 text-sm font-bold text-[#1B3FB8]">{t.moderator}</p>
        <button type="button" aria-pressed={!sound} onClick={() => setSound(!sound)} aria-label={sound ? t.moderatorQuiet : t.moderatorSpeak} title={sound ? t.moderatorQuiet : t.moderatorSpeak} className="grid h-11 w-11 place-items-center rounded-xl">
          {sound ? <Volume2 className="h-5 w-5" aria-hidden="true" /> : <VolumeX className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>
      <p aria-live="polite" className="font-bold">{lines[key][lang]}</p>
      {question && (
        <div aria-live="polite" className="rounded-xl bg-white p-3">
          <h3 className="text-sm font-bold text-[#1B3FB8]">{forMe ? t.questionYou : t.questionPartner}</h3>
          <p className="text-lg font-extrabold">{question[lang]}</p>
        </div>
      )}
      {t.guides[key].length > 0 && (
        <ul className="list-disc space-y-0.5 pl-5 text-sm">{t.guides[key].map((line) => <li key={line}>{line}</li>)}</ul>
      )}
      {nudge && <p role="status" className="rounded-xl bg-[#FFF4D6] px-3 py-2 text-sm font-bold text-[#6B4700]">{t.nudges[nudge]}</p>}
      {children}
    </section>
  );
}
