// The video call with the current partner. One object per round.
import type { Signal } from './logic';
import { decide, shouldGreetAgain } from './signals';

export type Media = { mic: MediaStreamTrack; camera: MediaStreamTrack | null };
export type CallState = 'waiting' | 'connecting' | 'connected' | 'failed' | 'left';
type Look = { camera: boolean; muted: boolean };

const GATHER_MS = 2500;

const gathered = (pc: RTCPeerConnection) => new Promise<void>((resolve) => {
  if (pc.iceGatheringState === 'complete') return resolve();
  const timer = setTimeout(resolve, GATHER_MS);
  pc.onicegatheringstatechange = () => {
    if (pc.iceGatheringState === 'complete') { clearTimeout(timer); resolve(); }
  };
});

export function createCall(o: {
  offerer: boolean;
  iceServers: RTCIceServer[];
  media: Media;
  look: () => Look;
  send: (kind: Signal['kind'], data: string) => Promise<unknown>;
  onChange: () => void;
  onBoard: (text: string) => void;
  onBoardOpen: () => void;
}) {
  let pc: RTCPeerConnection | null = null;
  let channel: RTCDataChannel | null = null;
  let board: RTCDataChannel | null = null; // mouse pointers and highlights
  let helloId = '';
  let offerId = '';
  let tries = 0;
  let closed = false;
  let work: Promise<unknown> = Promise.resolve();
  const call = {
    state: 'waiting' as CallState,
    since: performance.now(),
    remote: null as MediaStream | null,
    partner: { camera: false, muted: false } as Look,
    handle, tick, setCamera, tellPartner, sendBoard, close, greet,
  };

  function setState(state: CallState) {
    if (closed) return;
    call.state = state;
    call.since = performance.now();
    o.onChange();
  }

  const post = (kind: Signal['kind'], data: object) =>
    o.send(kind, JSON.stringify(data)).catch((error) => console.error(`Call message ${kind} not sent:`, error.message));

  function greet() {
    helloId = crypto.randomUUID();
    return post('hello', { id: helloId });
  }

  function drop() {
    pc?.close();
    pc = null;
    call.remote = null;
    call.partner = { camera: false, muted: false };
  }

  function fresh() {
    drop();
    const made = new RTCPeerConnection({ iceServers: o.iceServers });
    const remote = new MediaStream();
    pc = made;
    call.remote = remote;
    channel = made.createDataChannel('look', { negotiated: true, id: 0 });
    channel.onopen = tellPartner;
    channel.onmessage = ({ data }) => {
      try { call.partner = JSON.parse(data); o.onChange(); } catch { /* not ours */ }
    };
    board = made.createDataChannel('board', { negotiated: true, id: 1 });
    board.onopen = o.onBoardOpen;
    board.onmessage = ({ data }) => o.onBoard(data);
    made.ontrack = ({ track }) => { remote.addTrack(track); o.onChange(); };
    made.onconnectionstatechange = () => {
      if (pc !== made) return;
      const state = made.connectionState;
      if (state === 'connected') { tries = 0; setState('connected'); }
      else if (state === 'failed') setState('failed');
      else if (state === 'disconnected') setState('connecting');
    };
    setState('connecting');
    return made;
  }

  async function makeOffer(to: string) {
    const made = fresh();
    const id = crypto.randomUUID();
    offerId = id;
    made.addTransceiver(o.media.mic, { direction: 'sendrecv' });
    made.addTransceiver(o.media.camera ?? 'video', { direction: 'sendrecv' });
    await made.setLocalDescription();
    await gathered(made);
    if (pc === made) await post('offer', { id, to, sdp: made.localDescription!.sdp });
  }

  async function makeAnswer(id: string, sdp: string) {
    const made = fresh();
    await made.setRemoteDescription({ type: 'offer', sdp });
    for (const line of made.getTransceivers()) {
      line.direction = 'sendrecv';
      await line.sender.replaceTrack(line.receiver.track.kind === 'audio' ? o.media.mic : o.media.camera);
    }
    await made.setLocalDescription();
    await gathered(made);
    if (pc === made) await post('answer', { id, sdp: made.localDescription!.sdp });
  }

  function handle(signals: Signal[]) {
    if (!signals.length) return;
    work = work.then(async () => {
      if (closed) return;
      const decision = decide(signals, { offerer: o.offerer, helloId, offerId });
      if (decision?.act === 'offer') await makeOffer(decision.to);
      else if (decision?.act === 'answer') await makeAnswer(decision.id, decision.sdp);
      else if (decision?.act === 'accept') {
        if (pc?.signalingState === 'have-local-offer') await pc.setRemoteDescription({ type: 'answer', sdp: decision.sdp });
      } else if (decision?.act === 'left') { drop(); setState('left'); }
    }).catch((error) => {
      console.error('The call could not be set up:', error);
      setState('failed');
    });
  }

  function tick(partnerOnline: boolean) {
    const sinceMs = performance.now() - call.since;
    if (!shouldGreetAgain({ offerer: o.offerer, state: call.state, sinceMs, tries, partnerOnline })) return;
    tries++;
    if (call.state !== 'failed') setState(call.state); // restarts the wait
    else call.since = performance.now();
    greet();
  }

  async function setCamera() {
    const line = pc?.getTransceivers().find((t) => t.receiver.track.kind === 'video');
    await line?.sender.replaceTrack(o.media.camera).catch((error) => console.error('Camera not changed:', error));
    tellPartner();
  }

  function tellPartner() {
    if (channel?.readyState === 'open') channel.send(JSON.stringify(o.look()));
  }

  function sendBoard(text: string) {
    if (board?.readyState === 'open') board.send(text);
  }

  function close() {
    drop();
    closed = true;
  }

  return call;
}
export type Call = ReturnType<typeof createCall>;
