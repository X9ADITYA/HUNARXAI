// Runs one student's test: asks the server for the phase, keeps the call up, records and uploads.
import { type PeerApi } from './api';
import { createBoard, gzip } from './board';
import { createCall, type Call, type Media } from './call';
import { clockOffset, isSilent, LATE_MS, nextSeq, pieceMs, pollDelay, shouldRecord, VIDEO_LATE_MS, type Phase, type Room } from './logic';
import { shrinkCamera, type SmallCamera, videoRecorder, voiceRecorder } from './recorder';
import { createUploads } from './uploads';
import { retry } from '../test-lab/api';
import { wait } from './wait';

export const CAMERA = { width: 640, height: 480, frameRate: 20 };

export function enterRoom({ api, sessionId, media, onChange }: {
  api: PeerApi; sessionId: string; media: Media; onChange: (view: RoomView) => void;
}) {
  let room: Room | null = null;
  let call: Call | null = null;
  let round = 0;
  let after = 0;
  let offset = 0;
  let online = true;
  let problem = '';
  let muted = false;
  let cameraProblem = false;
  let micLost = false;
  let done = false;
  let stopped = false;
  let uploads = { pending: 0, lost: 0 };
  let videoPending = 0;
  let piece: { phase: number; seq: number; endsAt: number } | null = null;
  let videoPiece: { phase: number; seq: number } | null = null;
  let smallCamera: SmallCamera | null = null; // what the video recording sees

  let quietSince = Date.now();
  let traceSeq = { phase: -1, seq: -1 };
  let wake = () => {};

  // The recording has its own copy of the microphone, so it continues while the call has no sound.
  const recordedMic = media.mic.clone();
  const voice = voiceRecorder();
  const video = videoRecorder();
  const now = () => Date.now() + offset;

  const view = () => ({
    room, offset, online, problem, muted, cameraProblem, micLost, done, uploads, videoPending,
    recording: { voice: Boolean(piece), video: Boolean(videoPiece) && Boolean(smallCamera) },
    camera: media.camera,
    quietMs: muted ? 0 : Date.now() - quietSince,
    call: call && { state: call.state, since: call.since, remote: call.remote, partner: call.partner },
  });
  const emit = () => { if (!stopped) onChange(view()); };

  const queue = createUploads({
    put: (p) => api.audio(sessionId, p.phase, p.seq, p.blob),
    now, wait,
    onChange: (state) => { uploads = state; emit(); },
  });
  // Video is only sent while no voice piece is waiting.
  const videoQueue = createUploads({
    put: (p, signal) => api.video(sessionId, p.phase, p.seq, p.blob, signal),
    now, wait,
    turn: () => queue.idle(),
    onChange: ({ pending }) => { videoPending = pending; emit(); },
  });

  const traceQueue = createUploads({
    put: (p) => api.trace(sessionId, p.phase, p.seq, p.blob),
    now, wait,
    turn: () => queue.idle(),
    onChange: () => {},
  });
  let packing: Promise<unknown> = Promise.resolve();
  const board = createBoard({
    now,
    send: (text) => call?.sendBoard(text),
    save(phase, events) {
      const seq = nextSeq(phase.startsAt, now(), traceSeq.phase === phase.index ? traceSeq.seq : -1);
      traceSeq = { phase: phase.index, seq };
      packing = packing.then(async () => {
        traceQueue.add({ phase: phase.index, seq, blob: await gzip(events), until: Date.parse(phase.endsAt) + VIDEO_LATE_MS });
      }).catch((error) => console.error('The board log was not saved:', error));
    },
  });

  // Hears whether the student speaks, so the moderator can say something when it is quiet.
  const ear = new AudioContext();
  const listening = ear.createAnalyser();
  ear.createMediaStreamSource(new MediaStream([recordedMic])).connect(listening);
  const samples = new Uint8Array(listening.fftSize);
  const earTimer = setInterval(() => {
    listening.getByteTimeDomainData(samples);
    if (samples.some((v) => Math.abs(v - 128) > 6)) quietSince = Date.now();
  }, 300);

  function applySound() {
    recordedMic.enabled = !muted;
    media.mic.enabled = !muted && !isSilent(room?.phase ?? null);
  }

  function record() {
    const phase = room?.status === 'live' ? room.phase : null;
    const wanted = !stopped && !micLost && shouldRecord(phase, now()) ? phase : null;
    if (!wanted) {
      piece = null;
      voice.stop();
      video.stop();
      videoPiece = null;
      return;
    }
    if (piece?.phase === wanted.index && now() < piece.endsAt) return;
    startPiece(wanted, piece?.phase === wanted.index ? piece.seq : -1);
  }

  function startPiece(phase: Phase, lastSeq: number) {
    const length = pieceMs(phase.endsAt, now(), room!.segmentSeconds);
    const mine = { phase: phase.index, seq: nextSeq(phase.startsAt, now(), lastSeq), endsAt: now() + length };
    piece = mine;
    const until = Date.parse(phase.endsAt) + LATE_MS;
    voice.next([recordedMic], (blob) => {
      queue.add({ phase: mine.phase, seq: mine.seq, blob, until });
      videoQueue.interrupt();
    }).catch((error) => {
      console.error('Recording stopped:', error);
      loseMic();
    });
    wait(length).then(() => { if (piece === mine) { mine.endsAt = 0; record(); } });
    startVideo(phase);
  }

  /** Runs beside the voice recorder and never affects it. */
  function startVideo(phase: Phase) {
    if (!smallCamera) return;
    const lastSeq = videoPiece?.phase === phase.index ? videoPiece.seq : -1;
    const mine = { phase: phase.index, seq: nextSeq(phase.startsAt, now(), lastSeq) };
    videoPiece = mine;
    const until = Date.parse(phase.endsAt) + VIDEO_LATE_MS;
    video.next([smallCamera.track, recordedMic], (blob) => videoQueue.add({ ...mine, blob, until })).catch((error) => {
      console.error('Video is not being recorded:', error);
      dropSmallCamera();
      emit();
    });
  }

  function dropSmallCamera() {
    video.stop();
    smallCamera?.stop();
    smallCamera = null;
  }

  /** Follows the camera: records from now on, also in the middle of a piece. */
  async function followCamera() {
    const camera = media.camera;
    if (!camera) return dropSmallCamera();
    camera.onended = () => {
      if (media.camera !== camera) return;
      cameraProblem = true;
      media.camera = null;
      dropSmallCamera();
      emit();
      call?.setCamera();
    };
    const small = await shrinkCamera(camera).catch((error) => {
      console.error('Video is not being recorded:', error);
      return null;
    });
    if (!small) return;
    if (media.camera !== camera || stopped || done) return small.stop();
    smallCamera = small;
    if (piece && room?.phase?.index === piece.phase) startVideo(room.phase);
    emit();
  }

  function loseMic() {
    micLost = true;
    record();
    emit();
  }
  recordedMic.onended = loseMic;

  function connect(next: Room) {
    if (next.phase!.round !== round) {
      call?.close();
      round = next.phase!.round;
      const controller = createCall({
        offerer: next.offerer,
        iceServers: next.iceServers,
        media,
        look: () => ({ camera: Boolean(media.camera), muted }),
        send: (kind, data) => retry(() => {
          if (call !== controller) throw new Error('this round is over');
          return api.signal(sessionId, kind, data);
        }, 3, 700),
        onChange: emit,
        onBoard: (text) => (text === 'next' ? wake() : board.receive(text)),
        onBoardOpen: () => board.resend(),
      });
      call = controller;
      controller.greet();
    }
    call!.handle(next.signals);
    call!.tick(next.partner?.online ?? false);
  }

  async function run() {
    while (!stopped) {
      const sentAt = Date.now();
      try {
        const next = await api.room(sessionId, after);
        if (stopped) return;
        offset = clockOffset(next.serverNow, sentAt, Date.now());
        after = Math.max(after, ...next.signals.map((s) => s.id));
        if (next.phase?.index !== room?.phase?.index) quietSince = Date.now();
        room = next;
        board.begin(next.status === 'live' ? next.phase : null);
        online = true;
        problem = '';
        if (next.status === 'live' && next.phase) connect(next);
      } catch (error) {
        const { status, message } = error as { status?: number; message: string };
        online = false;
        problem = status && status >= 400 && status < 500 ? message : '';
      }
      if (stopped) return;
      applySound();
      record();
      emit();
      if (room?.status === 'finished' || room?.status === 'not_matched') break;
      await Promise.race([new Promise<void>((resolve) => { wake = resolve; }), wait(pollDelay(room?.phase?.endsAt ?? (room?.status === 'waiting' ? room.startsAt : null), now()))]);
    }
    if (!stopped) await close();
  }

  /** Ends the call and the recording; the last pieces still go up. */
  async function close() {
    board.begin(null);
    clearInterval(earTimer);
    ear.close();
    call?.close();
    call = null;
    piece = null;
    await voice.finish();
    await Promise.race([video.finish(), wait(3000)]);
    [media.mic, recordedMic, media.camera, smallCamera].forEach((track) => track?.stop());
    media.camera = smallCamera = videoPiece = null;
    await queue.idle();
    done = true;
    emit();
    await packing;
    await traceQueue.idle();
    await videoQueue.idle();
    window.removeEventListener('beforeunload', ask);
    window.removeEventListener('pagehide', bye);
  }

  const busy = () => (room?.status === 'live' && !stopped) || uploads.pending > 0 || videoPending > 0;
  const ask = (event: BeforeUnloadEvent) => { if (busy()) event.preventDefault(); };
  const bye = () => {
    if (call) api.signal(sessionId, 'bye', '{}', true).catch(() => {});
  };
  window.addEventListener('beforeunload', ask);
  window.addEventListener('pagehide', bye);
  followCamera();
  run();

  return {
    view,
    board,
    /** In a friends' room: this student wants the next step, or ends the test. */
    async goOn(end = false) {
      const phase = room?.phase;
      if (!phase) return;
      const { moved } = await api.next(sessionId, phase.index, end);
      if (moved) call?.sendBoard('next');
      wake();
    },
    setMuted(value: boolean) {
      muted = value;
      applySound();
      call?.tellPartner();
      emit();
    },
    async setCamera(on: boolean) {
      cameraProblem = false;
      if (on && !media.camera) {
        try {
          const camera = (await navigator.mediaDevices.getUserMedia({ video: CAMERA })).getVideoTracks()[0];
          if (stopped || done || media.camera) return camera.stop();
          media.camera = camera;
        } catch {
          cameraProblem = true;
        }
      } else if (!on) {
        const camera = media.camera;
        media.camera = null;
        dropSmallCamera();
        camera?.stop();
      }
      emit();
      if (on) followCamera();
      await call?.setCamera();
    },
    /** The student left the page: tell the partner, and finish sending what was recorded. */
    leave() {
      if (stopped || done) return;
      bye();
      stopped = true;
      close();
    },
  };
}
export type RoomControl = ReturnType<typeof enterRoom>;
export type RoomView = {
  room: Room | null; offset: number; online: boolean; problem: string;
  muted: boolean; cameraProblem: boolean; micLost: boolean; done: boolean;
  uploads: { pending: number; lost: number };
  videoPending: number;
  recording: { voice: boolean; video: boolean };
  camera: MediaStreamTrack | null;
  call: Pick<Call, 'state' | 'since' | 'remote' | 'partner'> | null;
};
