import { useEffect, useRef, useState } from 'react';
import { primary } from '../hiring/common';
import { warning } from './PeerShell';
import { CAMERA } from './room';
import { TEXT } from './text';

export default function MicCheck({ lang, note, onReady }) {
  const t = TEXT[lang];
  const [wantCamera, setWantCamera] = useState(true);
  const [media, setMedia] = useState(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState(false);
  const preview = useRef(null);
  const handedOver = useRef(false);

  useEffect(() => () => {
    if (!handedOver.current) [media?.mic, media?.camera].forEach((track) => track?.stop());
  }, [media]);

  useEffect(() => {
    if (!media) return undefined;
    if (preview.current) preview.current.srcObject = media.camera && new MediaStream([media.camera]);
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(new MediaStream([media.mic])).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const timer = setInterval(() => {
      analyser.getByteTimeDomainData(samples);
      const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v - 128)), 0) / 128;
      setLevel(peak);
      if (peak > 0.06) setHeard(true);
    }, 150);
    return () => {
      clearInterval(timer);
      context.close();
    };
  }, [media]);

  const turnOn = async () => {
    setProblem('');
    setBusy(true);
    try {
      const sound = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const picture = wantCamera && await navigator.mediaDevices.getUserMedia({ video: CAMERA }).catch(() => setProblem(t.cameraFailed));
      setMedia({ mic: sound.getAudioTracks()[0], camera: picture ? picture.getVideoTracks()[0] : null });
    } catch {
      setProblem(t.micBlocked);
    } finally {
      setBusy(false);
    }
  };

  const enter = () => {
    handedOver.current = true;
    onReady(media);
  };

  return (
    <section className="space-y-4">
      <h2 className="font-display text-xl font-extrabold">{t.checkTitle}</h2>
      <p>{t.checkIntro} {t.headphones}</p>
      {note}
      {problem && <p role="alert" className={warning}>{problem}</p>}
      {!media ? (
        <div className="space-y-3">
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" checked={wantCamera} onChange={(e) => setWantCamera(e.target.checked)} /> {t.useCamera}
          </label>
          <p className="text-sm">{t.cameraInfo}</p>
          <button type="button" disabled={busy} onClick={turnOn} className={primary}>{t.turnOn}</button>
        </div>
      ) : (
        <div className="max-w-md space-y-3">
          {media.camera && <video ref={preview} autoPlay muted playsInline aria-label={t.you} className="w-full -scale-x-100 rounded-2xl bg-black" />}
          <div className="h-3 overflow-hidden rounded bg-[#DDE5FA]" role="meter" aria-label={t.level} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(level * 250))}>
            <div className="h-full bg-[#0EA874]" style={{ width: `${Math.min(100, level * 250)}%` }} />
          </div>
          <p role="status" className="font-bold">{heard ? t.heard : t.saySomething}</p>
          <button type="button" disabled={!heard} onClick={enter} className={primary}>{t.ready}</button>
          {!heard && <button type="button" onClick={enter} className="block min-h-11 text-sm underline">{t.readyAnyway}</button>}
        </div>
      )}
    </section>
  );
}
