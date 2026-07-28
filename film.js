/* ============================================================
   ANTILIA — 9:16 reel renderer

   Deterministic timeline driven by an external clock. main.js builds the
   scene in FILM_MODE (no rAF loop, no viewer UI); this module owns the
   camera, the section cut, the captions and the frame stepping.

   Shot boundaries are the actual speech-pause boundaries measured from the
   voiceover with ffmpeg silencedetect, so every cut lands between words.
   ============================================================ */

import { drawOverlay } from './overlay.js';

const A = window.ANTILIA;
const { camera, renderer, scene, layers, cutPlane, setCut, setNight, stepScene, floorY } = A;

// bottom caption box — the voiceover already carries the words, so it is off by
// default. Set true to burn subtitles back in.
export const SHOW_CAPTIONS = false;

export const FPS = 30;
export const DURATION = 39.144;          // matches the mp3 exactly

const W = 1080, HGT = 1920;

renderer.setPixelRatio(1);
renderer.setSize(W, HGT, false);
camera.aspect = W / HGT;
camera.fov = 56;                          // wider than the viewer: 9:16 is a narrow window
camera.updateProjectionMatrix();

// the viewer's intro scene queues a camera flight — the film drives the camera itself
A.flyTo = () => {};

const CUT = {
  service: floorY(8) - 0.8,
  cinema:  floorY(9) - 0.8,
  ball:    floorY(10) - 0.8,
  mandir:  floorY(11) - 0.8,
  pool:    floorY(12) - 0.8,
  snow:    floorY(13) - 0.8,
  parking: floorY(7) - 0.8,
};

/* ---- shot list -------------------------------------------------------
   t0/t1  seconds; cam/target are [from, to] and are interpolated with a
   gentle ease so every shot has motion. cut:null means the whole tower.  */
const SHOTS = [
  {
    t0: 0.00, t1: 5.00, cut: null, chip: '27 FLOORS',
    cam: [[152, 96, 188], [104, 116, 208]],
    tgt: [[0, 76, 0], [0, 84, 0]],
    cap: 'Mumbai mein ek ghar aisa hai jise chalane ke liye <b>ek chhote sheher jitni bijli</b> chahiye.',
  },
  {
    t0: 5.00, t1: 10.77, cut: null, chip: 'ANTILLA',
    cam: [[96, 26, 128], [88, 152, 122]],
    tgt: [[0, 16, 0], [0, 124, 0]],
    cap: 'Iska naam hai <b>Antilla</b> — apne Ambani ji ka ghar, aur ye <b>27 floors</b> ka hai.',
  },
  {
    t0: 10.77, t1: 17.04, cut: CUT.parking, chip: '168+ CARS',
    cam: [[66, 32, 70], [42, 19, 47]],
    tgt: [[0, 13, 0], [0, 9, 0]],
    cap: 'Sabse neeche ke <b>6 floors sirf gaadiyon</b> ke liye — jahaan <b>168 se zyada cars</b> khadi ho sakti hain.',
  },
  {
    t0: 17.04, t1: 20.26, cut: CUT.service, chip: 'CAR SERVICE',
    cam: [[17, 47.5, 19], [8.5, 44.2, 10.5]],
    tgt: [[0, 39, 2], [0, 38.7, 2]],
    cap: 'Aur ek <b>poora floor sirf car service</b> ke liye.',
  },
  {
    t0: 20.26, t1: 23.00, cut: CUT.cinema, chip: '50 SEATS',
    cam: [[23, 61, 26], [12, 56, 13]],
    tgt: [[-3, 44, 0], [-4, 43.4, 0]],
    cap: 'Upar ek <b>50 seats ka private cinema</b> hai…',
  },
  {
    t0: 23.00, t1: 24.30, cut: CUT.ball, chip: 'BALLROOM',
    cam: [[22, 67, 25], [13, 61, 14]],
    tgt: [[0, 50, 0], [0, 49.4, 0]],
    cap: '…ek <b>ballroom</b>…',
  },
  {
    t0: 24.30, t1: 25.60, cut: CUT.mandir, chip: 'MANDIR',
    cam: [[17, 63.5, 19], [9.5, 60.6, 11.5]],
    tgt: [[0, 56.6, 2], [0, 56.2, 2]],
    cap: '…ek <b>mandir</b>…',
  },
  {
    t0: 25.60, t1: 27.60, cut: CUT.pool, chip: 'SWIMMING POOL',
    cam: [[20, 78, 22], [10, 73, 11]],
    tgt: [[-4, 61.4, 0], [-4, 61.1, 0]],
    cap: '…<b>swimming pool</b>…',
  },
  {
    t0: 27.60, t1: 31.20, cut: CUT.snow, chip: 'SNOW ROOM',
    cam: [[18, 72.6, 22], [10, 70.8, 14]],
    tgt: [[-6, 68.5, 0], [-6, 68.4, 0]],
    cap: '…aur ek aisa room jahaan <b>button dabao</b>…',
  },
  {
    t0: 31.20, t1: 34.18, cut: CUT.snow, chip: 'SNOW ROOM',
    cam: [[10, 70.8, 14], [1, 69.6, 8.4]],
    tgt: [[-6, 68.4, 0], [-5.5, 68.7, 0]],
    cap: '…toh Mumbai ki garmi mein bhi <b>asli barf girti hai</b>.',
  },
  {
    t0: 34.18, t1: 37.21, cut: null, chip: '3 HELIPADS',
    cam: [[8, 218, 110], [46, 194, 84]],
    tgt: [[0, 154, 0], [0, 150, 0]],
    cap: 'Chhat pe ek nahi — <b>teen helipad</b> hain.',
  },
  {
    t0: 37.21, t1: DURATION, cut: null, chip: '', price: true,
    cam: [[168, 116, 198], [206, 126, 232]],
    tgt: [[0, 80, 0], [0, 82, 0]],
    cap: 'Iss ghar ki keemat hai bas… <b>17,000 crore rupees</b>.',
  },
];

// ---- composite canvas: 3d frame + reel furniture, exported directly ----
const out = document.createElement('canvas');
out.width = W; out.height = HGT;
out.id = 'out';
const octx = out.getContext('2d', { alpha: false });
document.getElementById('app').appendChild(out);
renderer.domElement.style.display = 'none';

let overlayState = { cap: '', chip: '', capAlpha: 0, chipAlpha: 0, priceAlpha: 0, progress: 0 };

const V = A.THREE.Vector3;
const lerp3 = (a, b, k) => new V(
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
);
const easeInOut = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

const shotAt = t => SHOTS.find(s => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1];

let lastShot = null;

function applyShot(shot, t) {
  const k = easeInOut(Math.min(1, Math.max(0, (t - shot.t0) / (shot.t1 - shot.t0))));
  camera.position.copy(lerp3(shot.cam[0], shot.cam[1], k));
  camera.lookAt(lerp3(shot.tgt[0], shot.tgt[1], k));

  if (shot !== lastShot) {
    setCut(shot.cut);
    cutPlane.constant = shot.cut === null || shot.cut === undefined ? A.NO_CUT : shot.cut;
    lastShot = shot;
  }

  // caption and chip fade in at the head of each shot
  const inT = Math.min(1, (t - shot.t0) / 0.28);
  overlayState = {
    cap: SHOW_CAPTIONS ? shot.cap : '',
    chip: shot.chip || '',
    capAlpha: inT,
    chipAlpha: shot.chip ? inT * 0.96 : 0,
    priceAlpha: shot.price ? Math.min(1, (t - shot.t0) / 0.45) : 0,
    progress: t / DURATION,
  };
}

// ---- deterministic stepping ----
setNight(true);
layers['Labels'].visible = false;
layers['Facade'].visible = true;

let simT = 0;

/** Advance the simulation to frame `i` and render it. Frames must be
 *  requested in order starting at 0 so the physics accumulate correctly. */
function renderFrame(i) {
  const t = i / FPS;
  const dt = 1 / FPS;
  simT = t;
  stepScene(dt, t);
  applyShot(shotAt(t), t);
  renderer.render(scene, camera);
  // composite in the same task, while the WebGL drawing buffer is still valid
  octx.drawImage(renderer.domElement, 0, 0, W, HGT);
  drawOverlay(octx, W, HGT, overlayState);
}

/** Render frame `i` and return it as a JPEG data URL — no compositor involved. */
function exportFrame(i) {
  renderFrame(i);
  return out.toDataURL('image/jpeg', 0.94);
}

window.FILM = {
  FPS, DURATION,
  totalFrames: Math.round(DURATION * FPS),
  renderFrame, exportFrame,
  shots: SHOTS.map(s => ({ t0: s.t0, t1: s.t1, cap: s.cap.replace(/<[^>]+>/g, ''), chip: s.chip })),
  ready: true,
};

// draw frame 0 so the page isn't blank if opened directly
renderFrame(0);
