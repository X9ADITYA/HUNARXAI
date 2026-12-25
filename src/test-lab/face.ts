// On-device face detection: nothing leaves the browser.
const VERSION = '1.5.0';
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
const MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

export type Look = { faces: number; turn: 'left' | 'right' | 'centre' };

export async function loadFaceReader(): Promise<(video: HTMLVideoElement) => Look> {
  const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
  const files = await FilesetResolver.forVisionTasks(WASM);
  const model = await FaceLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: MODEL },
    runningMode: 'VIDEO',
    numFaces: 2,
  });
  return (video) => {
    const faces = model.detectForVideo(video, performance.now()).faceLandmarks;
    return { faces: faces.length, turn: faces.length ? turnOf(faces[0]) : 'centre' };
  };
}

/** Where the nose sits between the two cheek edges, in the unmirrored camera image. */
export function turnOf(points: { x: number }[]): Look['turn'] {
  const nose = points[1].x;
  const a = points[234].x;
  const b = points[454].x;
  const ratio = (nose - Math.min(a, b)) / (Math.abs(b - a) || 1);
  if (ratio > 0.68) return 'left';
  if (ratio < 0.32) return 'right';
  return 'centre';
}
