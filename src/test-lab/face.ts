// On-device face detection: nothing leaves the browser.
const VERSION = '1.5.0';
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
const MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

/** `turn` is how far the head is turned; plus is the person's own left. Null without a face. */
export type Look = { faces: number; turn: number | null };

export async function loadFaceReader(): Promise<(video: HTMLVideoElement | HTMLCanvasElement) => Look> {
  const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
  const files = await FilesetResolver.forVisionTasks(WASM);
  const model = await FaceLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: MODEL },
    runningMode: 'VIDEO',
    numFaces: 2,
  });
  return (video) => {
    const faces = model.detectForVideo(video, performance.now()).faceLandmarks;
    return { faces: faces.length, turn: faces.length ? turnOf(faces[0]) : null };
  };
}

/**
 * Where the nose tip sits between the two cheek edges, from -50 to 50, in the
 * unmirrored picture. A 10 degree turn moves it by about 10. The model's own head
 * pose was tried and moves far less.
 */
export function turnOf(points: { x: number }[]): number {
  const a = points[234].x;
  const b = points[454].x;
  return ((points[1].x - Math.min(a, b)) / (Math.abs(b - a) || 1) - 0.5) * 100;
}

export type Turn = 'face' | 'left' | 'right';
const STEADY_READS = 5;
const TURNED = 10;

/**
 * Follows one person through: look ahead, turn one way, turn the other way.
 *
 * Turns are measured from how this person sits, so a camera off to one side is
 * fine. Some cameras mirror their picture, so the first turn may read as either
 * side; the second must then be the opposite one.
 */
export function createTurnCheck() {
  let steady: number[] = [];
  let centre: number | null = null;
  let first = 0;
  return (turn: number | null): { passed: Turn | null; turned: number } => {
    if (turn === null) return { passed: null, turned: 0 };
    if (centre === null) {
      steady = [...steady, turn].slice(-STEADY_READS);
      const still = steady.length === STEADY_READS && Math.max(...steady) - Math.min(...steady) < 5;
      if (!still || Math.abs(turn) > 25) return { passed: null, turned: 0 };
      centre = steady.reduce((sum, v) => sum + v, 0) / STEADY_READS;
      return { passed: 'face', turned: 0 };
    }
    const turned = turn - centre;
    const side = Math.abs(turned) > TURNED ? Math.sign(turned) : 0;
    if (side && !first) {
      first = side;
      return { passed: 'left', turned: Math.abs(turned) };
    }
    // Shown as if the first turn was the left one, which is what was asked for.
    const shown = turned * (first || 1);
    return { passed: side && side === -first ? 'right' : null, turned: shown };
  };
}
