import * as THREE from 'three';
import { OrbitControls } from './lib/OrbitControls.js';
import { RoomEnvironment } from './lib/RoomEnvironment.js';

/* ============================================================
   ANTILIA — procedural interactive 3D
   27 floors | 6 parking floors (168 cars) | car-service floor
   50-seat cinema | ballroom | mandir | pool | snow room
   hanging gardens | residences | 3 helipads
   ============================================================ */

// film.html sets this before loading the module: the scene is built identically
// but the viewer UI and the rAF loop are skipped so frames can be stepped exactly
const FILM_MODE = !!window.__FILM__;

const H = 6;                    // floor height
const FLOORS = 27;
const floorY = n => (n - 1) * H;      // base y of floor n (1-indexed)
const TOP_Y = FLOORS * H;             // 162

// ---------- renderer / scene / camera ----------
const app = document.getElementById('app');
// film mode reads the drawing buffer back into a 2d canvas, which needs it preserved
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: !!window.__FILM__ });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.localClippingEnabled = true;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();

// image-based lighting so metal, glass and car paint have something to reflect
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
}

const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.5, 3000);
camera.position.set(150, 110, 190);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 75, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxDistance = 700;
controls.minDistance = 12;
controls.maxPolarAngle = Math.PI * 0.52;

// ---------- lights ----------
const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x3a3a30, 0.85);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff2dd, 2.0);
sun.position.set(140, 220, 90);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -140; sun.shadow.camera.right = 140;
sun.shadow.camera.top = 220;  sun.shadow.camera.bottom = -40;
sun.shadow.camera.far = 700;
sun.shadow.bias = -0.0004;
scene.add(sun);

const fillMoon = new THREE.DirectionalLight(0x7fa8ff, 0.0); // night key light
fillMoon.position.set(-120, 180, -80);
scene.add(fillMoon);

// ---------- helpers: canvas textures ----------
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// lit-window grid (used as emissiveMap on glass at night)
const windowTex = canvasTexture(256, 256, ctx => {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 256, 256);
  const cols = 10, rows = 8;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    if (Math.random() < 0.62) {
      const warm = Math.random() < 0.8;
      ctx.fillStyle = warm ? `rgba(255,${190 + (Math.random() * 40) | 0},120,1)` : '#cfe4ff';
      ctx.fillRect(i * 25.6 + 4, j * 32 + 6, 17, 20);
    }
  }
});
windowTex.wrapS = windowTex.wrapT = THREE.RepeatWrapping;
windowTex.repeat.set(2.2, 1.5);

function skyTexture(top, mid, bottom) {
  const t = canvasTexture(4, 256, ctx => {
    const grd = ctx.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, top); grd.addColorStop(0.62, mid); grd.addColorStop(1, bottom);
    ctx.fillStyle = grd; ctx.fillRect(0, 0, 4, 256);
  });
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}
const skyDayTex   = skyTexture('#3f7fc4', '#9fc6e6', '#e2ebf2');
const skyNightTex = skyTexture('#04060d', '#0b1424', '#243349');

const helipadTex = canvasTexture(256, 256, ctx => {
  ctx.fillStyle = '#20262c'; ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#e8c25a'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.arc(128, 128, 100, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#f2f5f8'; ctx.font = 'bold 130px Arial';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('H', 128, 136);
});

// procedural ripple normal map for the pool
const waterNormalTex = (() => {
  const size = 128;
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let yy = 0; yy < size; yy++) for (let xx = 0; xx < size; xx++) {
    const u = xx / size * Math.PI * 2, v = yy / size * Math.PI * 2;
    const dx = Math.cos(u * 3) * 0.5 + Math.cos(u * 5 + v * 2) * 0.3;
    const dz = Math.sin(v * 4) * 0.5 + Math.sin(v * 3 + u * 2) * 0.3;
    const i = (yy * size + xx) * 4;
    img.data[i]     = 128 + dx * 42;
    img.data[i + 1] = 128 + dz * 42;
    img.data[i + 2] = 255;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 3);
  return t;
})();

const asphaltTex = canvasTexture(128, 128, ctx => {
  ctx.fillStyle = '#34383e'; ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.025})`;
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 6, 6);
  }
});
asphaltTex.wrapS = asphaltTex.wrapT = THREE.RepeatWrapping;
asphaltTex.repeat.set(14, 14);
asphaltTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
asphaltTex.generateMipmaps = true;
asphaltTex.minFilter = THREE.LinearMipmapLinearFilter;

// ---------- materials ----------
const M = {
  slab:     new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.85 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0xcfc9bc, roughness: 0.9 }),
  core:     new THREE.MeshStandardMaterial({ color: 0x9a9690, roughness: 0.92 }),
  column:   new THREE.MeshStandardMaterial({ color: 0xd8d2c6, roughness: 0.8 }),
  glass:    new THREE.MeshPhysicalMaterial({
              color: 0x9fc8e8, roughness: 0.12, metalness: 0.1,
              transparent: true, opacity: 0.34, side: THREE.DoubleSide,
              emissive: 0xffc873, emissiveMap: windowTex, emissiveIntensity: 0,
              depthWrite: false }),
  darkFloor:new THREE.MeshStandardMaterial({ color: 0x1c1e26, roughness: 0.5 }),
  gloss:    new THREE.MeshStandardMaterial({ color: 0x4a3c2a, roughness: 0.22, metalness: 0.45 }),
  marble:   new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.25, metalness: 0.05 }),
  gold:     new THREE.MeshStandardMaterial({ color: 0xd9a83c, roughness: 0.25, metalness: 0.95 }),
  wood:     new THREE.MeshStandardMaterial({ color: 0xa8794a, roughness: 0.6 }),
  redSeat:  new THREE.MeshStandardMaterial({ color: 0x8e1f2a, roughness: 0.6 }),
  water:    new THREE.MeshPhysicalMaterial({ color: 0x0f88ad, roughness: 0.16, metalness: 0.0,
              transparent: true, opacity: 0.78, reflectivity: 0.35,
              emissive: 0x0d7fa6, emissiveIntensity: 0.55,
              normalMap: waterNormalTex, normalScale: new THREE.Vector2(0.5, 0.5),
              clearcoat: 0.25, clearcoatRoughness: 0.25 }),
  green:    new THREE.MeshStandardMaterial({ color: 0x3d7a34, roughness: 0.9 }),
  leaf:     new THREE.MeshStandardMaterial({ color: 0x4d9440, roughness: 0.85 }),
  leafDark: new THREE.MeshStandardMaterial({ color: 0x35702c, roughness: 0.85 }),
  trunk:    new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.9 }),
  white:    new THREE.MeshStandardMaterial({ color: 0xf2f2f0, roughness: 0.5 }),
  screenGlow:new THREE.MeshBasicMaterial({ color: 0xcfe8ff }),
  warmGlow: new THREE.MeshBasicMaterial({ color: 0xffd27a }),
  iceGlow:  new THREE.MeshBasicMaterial({ color: 0xbfeaff }),
  frost:    new THREE.MeshPhysicalMaterial({ color: 0xd8f2ff, roughness: 0.4, transparent: true,
              opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }),
  helipad:  new THREE.MeshStandardMaterial({ map: helipadTex, roughness: 0.8 }),
  steel:    new THREE.MeshStandardMaterial({ color: 0x8a929c, roughness: 0.4, metalness: 0.8 }),
  red:      new THREE.MeshStandardMaterial({ color: 0xc23b2e, roughness: 0.6 }),
};

// ---------- layer registry ----------
const layers = {};
function layer(name) {
  if (!layers[name]) { layers[name] = new THREE.Group(); layers[name].name = name; scene.add(layers[name]); }
  return layers[name];
}
const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
function put(mesh, x, y, z, parent, shadow = true) {
  mesh.position.set(x, y, z);
  if (shadow) { mesh.castShadow = true; mesh.receiveShadow = true; }
  parent.add(mesh);
  return mesh;
}

/* ============================================================
   MASSING — stacked offset blocks like the real tower
   zone: {from,to,w,d,x, open} — open zones get columns, no glass
   ============================================================ */
const ZONES = [
  { from: 1,  to: 6,  w: 42, d: 32, x: 0,    open: true  },  // parking podium
  { from: 7,  to: 7,  w: 42, d: 32, x: 0,    open: true  },  // car service
  { from: 8,  to: 12, w: 42, d: 32, x: 0,    open: false },  // cinema/ballroom/mandir/pool/snow
  { from: 13, to: 14, w: 36, d: 28, x: 0,    open: true  },  // hanging gardens
  { from: 15, to: 18, w: 46, d: 30, x: 3,    open: false },  // guest residences (cantilever +x)
  { from: 19, to: 20, w: 38, d: 28, x: 0,    open: true  },  // sky lounge
  { from: 21, to: 25, w: 44, d: 30, x: -2.5, open: false },  // family residences (cantilever -x)
  { from: 26, to: 27, w: 32, d: 26, x: 0,    open: false },  // crown
];
const zoneOf = n => ZONES.find(z => n >= z.from && n <= z.to);

// the pool sits on a raised deck rather than cutting the slab — a hole here
// would hang the basin into the mandir ceiling below
const POOL = { x0: -13, x1: 5, z0: -6, z1: 6, deck: 1.15, floor: 11 };

// --- structure: slabs, columns, core ---
{
  const g = layer('Structure');
  // slabs (one per floor + roof)
  for (let n = 1; n <= FLOORS + 1; n++) {
    const z = zoneOf(Math.min(n, FLOORS));
    const W = z.w + 1.2, D = z.d + 1.2, sy = floorY(n) - 0.3;
    put(box(W, 0.6, D, M.slab), z.x, sy, 0, g);
  }
  // columns on open floors
  ZONES.filter(z => z.open).forEach(z => {
    for (let n = z.from; n <= z.to; n++) {
      for (let cx = -z.w / 2 + 3; cx <= z.w / 2 - 2.9; cx += 9) {
        for (let cz = -z.d / 2 + 3; cz <= z.d / 2 - 2.9; cz += 8.6) {
          if (Math.abs(cx - 0) < 7 && cz < -9) continue; // skip core area
          const c = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, H - 0.6, 10), M.column);
          put(c, cx + z.x, floorY(n) + H / 2 - 0.3, cz, g);
        }
      }
    }
  });
  // service core (elevators) — full height, back of tower
  const core = box(13, TOP_Y + 2, 6.5, M.core);
  put(core, 0, (TOP_Y + 2) / 2, -12.5, g);
  // plinth + entrance
  put(box(50, 2, 40, M.concrete), 0, -1, 0, g);
  put(box(10, 4, 6, M.gold), 0, 2, 17, g); // gold entrance portal
}

/* ---- shared car builder -------------------------------------------------
   the parking floors instance these shapes for 168 cars; the service floor
   uses full groups so individual cars can be posed on the lift.          */
function taperedBox(w, h, d, topScaleX, topScaleZ) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const p = geo.attributes.position;
  for (let v = 0; v < p.count; v++) {
    if (p.getY(v) > 0) { p.setX(v, p.getX(v) * topScaleX); p.setZ(v, p.getZ(v) * topScaleZ); }
  }
  geo.computeVertexNormals();
  return geo;
}
const CAR_BODY_GEO = taperedBox(4.3, 0.9, 1.9, 0.9, 0.94);
const CAR_CAB_GEO  = taperedBox(2.15, 0.68, 1.72, 0.82, 0.86);
const CAR_WHEEL_GEO = (() => { const gg = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12); gg.rotateX(Math.PI / 2); return gg; })();
const CAR_GLASS = new THREE.MeshStandardMaterial({ color: 0x141821, roughness: 0.1, metalness: 0.5 });
const CAR_TYRE  = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.85 });

function makeCar(color) {
  const car = new THREE.Group();
  const body = new THREE.Mesh(CAR_BODY_GEO, new THREE.MeshStandardMaterial({ color, roughness: 0.28, metalness: 0.65 }));
  body.position.y = 0.78; car.add(body);
  const cab = new THREE.Mesh(CAR_CAB_GEO, CAR_GLASS);
  cab.position.set(-0.5, 1.55, 0); car.add(cab);
  for (const [ax, az] of [[1.35, 0.88], [1.35, -0.88], [-1.35, 0.88], [-1.35, -0.88]]) {
    const w = new THREE.Mesh(CAR_WHEEL_GEO, CAR_TYRE);
    w.position.set(ax, 0.34, az); car.add(w);
  }
  car.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return car;
}

// --- facade glass on closed zones ---
{
  const g = layer('Facade');
  ZONES.filter(z => !z.open).forEach(z => {
    const h = (z.to - z.from + 1) * H - 0.8;
    const glass = box(z.w, h, z.d, M.glass);
    glass.castShadow = false; glass.receiveShadow = false;
    put(glass, z.x, floorY(z.from) + h / 2 + 0.1, 0, g, false);
    // vertical mullions on front face
    for (let mx = -z.w / 2 + 3; mx < z.w / 2; mx += 6) {
      const m = box(0.22, h, 0.22, M.steel);
      put(m, z.x + mx, floorY(z.from) + h / 2 + 0.1, z.d / 2 + 0.05, g, false);
    }
  });
}

/* ============================================================
   FLOORS 1-6 — PARKING (168 cars) + FLOOR 7 — CAR SERVICE
   ============================================================ */
{
  const g = layer('Parking & Cars');

  const NCARS = 168;
  const bodies = new THREE.InstancedMesh(CAR_BODY_GEO, new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.65 }), NCARS);
  const cabs   = new THREE.InstancedMesh(CAR_CAB_GEO, CAR_GLASS, NCARS);
  const wheels = new THREE.InstancedMesh(CAR_WHEEL_GEO, CAR_TYRE, NCARS * 4);
  bodies.castShadow = cabs.castShadow = wheels.castShadow = true;
  bodies.receiveShadow = true;

  const palette = [0xc0c5cc, 0x14161a, 0x7a1f24, 0x1e3a5f, 0xd8d8d8, 0x3c4046, 0x5e0f0f, 0xa8862a, 0x0f3b2e];
  const dummy = new THREE.Object3D(); const col = new THREE.Color();
  let i = 0, wi = 0;
  for (let f = 1; f <= 6; f++) {
    const rows = [-5, 1, 7, 12.5];
    for (const rz of rows) {
      for (let k = 0; k < 7; k++) {
        const x = -18 + k * 6;
        const fy = floorY(f);
        const rot = (rz > 9 ? 0 : Math.PI) + (Math.random() - 0.5) * 0.05;
        const jitter = (Math.random() - 0.5) * 0.5;

        dummy.rotation.set(0, rot, 0);
        dummy.position.set(x + jitter, fy + 0.78, rz);
        dummy.updateMatrix();
        bodies.setMatrixAt(i, dummy.matrix);
        col.setHex(palette[(Math.random() * palette.length) | 0]);
        bodies.setColorAt(i, col);

        // cabin sits back from the nose
        dummy.position.set(x + jitter - Math.cos(rot) * 0.5, fy + 1.55, rz - Math.sin(rot) * 0.5);
        dummy.updateMatrix();
        cabs.setMatrixAt(i, dummy.matrix);

        // four wheels at the corners, in the car's local frame
        for (const [ax, az] of [[1.35, 0.88], [1.35, -0.88], [-1.35, 0.88], [-1.35, -0.88]]) {
          const wx = x + jitter + ax * Math.cos(rot) + az * Math.sin(rot);
          const wz = rz - ax * Math.sin(rot) + az * Math.cos(rot);
          dummy.rotation.set(0, rot, 0);
          dummy.position.set(wx, fy + 0.34, wz);
          dummy.updateMatrix();
          wheels.setMatrixAt(wi++, dummy.matrix);
        }
        i++;
      }
    }
  }
  bodies.instanceColor.needsUpdate = true;
  g.add(bodies, cabs, wheels);
  // ceiling strip lights on every parking level
  for (let f = 1; f <= 6; f++) {
    for (const lx of [-13, 13]) {
      const pl = new THREE.PointLight(0xdfe8f5, 5, 26, 1.8);
      pl.position.set(lx, floorY(f) + H - 1.2, 3);
      g.add(pl);
      const tube = box(9, 0.12, 0.3, M.white);
      put(tube, lx, floorY(f) + H - 1.0, 3, g, false);
    }
  }
  // parking floor lane markings
  for (let f = 1; f <= 6; f++) {
    const lane = box(38, 0.05, 0.35, M.white);
    put(lane, 0, floorY(f) + 0.03, -2, g, false);
    lane.castShadow = false;
  }

  // ---- floor 7: the workshop ----
  const y7 = floorY(7);
  const epoxy = new THREE.MeshStandardMaterial({ color: 0x3d444e, roughness: 0.35, metalness: 0.1 });
  put(box(40, 0.14, 30, epoxy), 0, y7 + 0.07, 0, g, false);

  // service bay outlines painted on the floor
  const paint = new THREE.MeshBasicMaterial({ color: 0xe8c25a });
  [[-11, 2], [1, 2], [13, 2]].forEach(([bx, bz]) => {
    [[-3.2, 0], [3.2, 0]].forEach(([ox]) => {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 7), paint);
      line.rotation.x = -Math.PI / 2;
      put(line, bx + ox, y7 + 0.15, bz, g, false);
    });
  });

  // two-post lift with a car raised on it
  for (const px of [-3.4, 3.4]) {
    put(box(0.55, 3.4, 0.55, M.steel), px, y7 + 1.7, 2, g);
    put(box(0.9, 0.25, 1.6, M.steel), px, y7 + 0.12, 2, g);
  }
  put(box(7.4, 0.22, 0.5, M.steel), 0, y7 + 3.3, 2, g);
  for (const az of [-0.9, 0.9]) {
    put(box(5.4, 0.2, 0.35, M.steel), 0, y7 + 2.6, 2 + az, g);
  }
  const raised = makeCar(0x7a1f24);
  raised.position.set(0, y7 + 2.7, 2);
  g.add(raised);

  // cars waiting their turn
  [[-11, 2, 0x1e3a5f, 0], [13, 2, 0xc0c5cc, 0], [-14, -9, 0x14161a, Math.PI / 2]].forEach(([x, z, c, rot]) => {
    const car = makeCar(c);
    car.position.set(x, y7, z); car.rotation.y = rot;
    g.add(car);
  });

  // workbench run along the back wall
  put(box(14, 0.12, 1.6, M.steel), -8, y7 + 1.0, -12, g);
  put(box(14, 1.0, 0.12, new THREE.MeshStandardMaterial({ color: 0x2b3138, roughness: 0.7 })), -8, y7 + 0.5, -12.7, g);
  for (let c = 0; c < 4; c++) {
    put(box(2.6, 0.85, 1.4, new THREE.MeshStandardMaterial({ color: 0xb4342a, roughness: 0.5, metalness: 0.3 })),
        -13.5 + c * 3.4, y7 + 0.43, -12, g);
  }
  // rolling tool chests
  [[6, -11], [10.5, -11]].forEach(([tx, tz]) => {
    put(box(1.5, 1.9, 0.9, new THREE.MeshStandardMaterial({ color: 0xb4342a, roughness: 0.45, metalness: 0.35 })), tx, y7 + 0.95, tz, g);
    put(box(1.55, 0.08, 0.95, M.steel), tx, y7 + 1.94, tz, g);
  });
  // tyre stacks
  [[16, -9], [16, -6], [17.5, -12]].forEach(([tx, tz], si) => {
    for (let t = 0; t < 4 - (si % 2); t++) {
      const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.46, 18), CAR_TYRE);
      put(tyre, tx, y7 + 0.23 + t * 0.48, tz, g);
    }
  });
  // parts shelving
  for (let sh = 0; sh < 3; sh++) {
    put(box(0.9, 0.1, 9, M.steel), -18.5, y7 + 0.9 + sh * 1.3, 4, g);
    for (const pz of [-0.2, 4, 8.2]) put(box(0.12, 3.9, 0.12, M.steel), -18.5, y7 + 1.95, pz, g);
  }
  for (let bxi = 0; bxi < 9; bxi++) {
    put(box(0.7, 0.55, 0.8, bxi % 2 ? M.wood : M.steel),
        -18.5, y7 + 1.25 + (bxi % 3) * 1.3, 0.6 + Math.floor(bxi / 3) * 3.2, g);
  }
  // overhead work lighting
  // warm wash over the lift bay so the raised car reads
  const bay = new THREE.PointLight(0xffd9a8, 20, 22, 1.7);
  bay.position.set(0, y7 + 4.4, 2); g.add(bay);
  for (const lx of [-9, 3, 14]) {
    const wl = new THREE.PointLight(0xf2f6ff, 22, 34, 1.6);
    wl.position.set(lx, y7 + H - 1.3, 0);
    g.add(wl);
    put(box(6, 0.12, 0.3, M.white), lx, y7 + H - 1.05, 0, g, false);
  }
}

/* ============================================================
   FLOOR 8 — PRIVATE CINEMA (50 seats)
   ============================================================ */
{
  const g = layer('Cinema (50 seats)');
  const y = floorY(8);
  put(box(40, 0.15, 30, M.darkFloor), 0, y + 0.08, 0, g);
  // screen with glow frame
  const screen = box(0.4, 4.4, 16, M.screenGlow);
  put(screen, -18.5, y + 2.9, 0, g, false);
  put(box(0.6, 5.0, 17, M.darkFloor), -18.9, y + 2.9, 0, g);
  const sLight = new THREE.PointLight(0xcfe8ff, 25, 30, 1.8);
  sLight.position.set(-16, y + 2.9, 0); g.add(sLight);
  for (const lx of [-6, 8]) {
    const al = new THREE.PointLight(0xffb877, 7, 26, 1.8);
    al.position.set(lx, y + 4.4, 12);
    g.add(al);
  }
  // 5 tiered rows x 10 seats = 50
  for (let r = 0; r < 5; r++) {
    const x = -8 + r * 4.6;
    const ry = y + 0.2 + r * 0.55;
    put(box(3.6, 0.55 + r * 0.55, 18, M.darkFloor), x, y + (0.55 + r * 0.55) / 2, 0, g); // tier step
    for (let s = 0; s < 10; s++) {
      const z = -8.1 + s * 1.8;
      put(box(1.4, 0.55, 1.35, M.redSeat), x, ry + 0.6, z, g);
      put(box(0.42, 1.4, 1.35, M.redSeat), x + 0.82, ry + 0.92, z, g);
    }
  }
}

/* ============================================================
   FLOOR 9 — BALLROOM   |   FLOOR 10 — MANDIR
   ============================================================ */
{
  const g = layer('Ballroom');
  const y = floorY(9);
  put(box(40, 0.15, 30, M.gloss), 0, y + 0.08, 0, g);
  // chandeliers
  for (const cx of [-11, 0, 11]) {
    const ch = new THREE.Group();
    ch.position.set(cx, y + H - 2.2, 0);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 6), M.gold);
    stem.position.y = 0.8; ch.add(stem);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), M.gold); ch.add(body);
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * Math.PI * 2;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), M.warmGlow);
      bulb.position.set(Math.cos(a) * 1.25, -0.35, Math.sin(a) * 1.25);
      ch.add(bulb);
    }
    const pl = new THREE.PointLight(0xffd27a, 30, 26, 1.9);
    pl.position.y = -0.5; ch.add(pl);
    g.add(ch);
  }
  // round tables + dance floor inlay
  put(new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 0.06, 32), M.marble), 0, y + 0.18, 0, g);
  [[-13, -8], [-13, 8], [13, -8], [13, 8], [0, -11], [0, 11]].forEach(([tx, tz]) => {
    put(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1, 8), M.gold), tx, y + 0.6, tz, g);
    put(new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.1, 20), M.white), tx, y + 1.1, tz, g);
    for (let c = 0; c < 8; c++) {
      const a = c / 8 * Math.PI * 2;
      const cx = tx + Math.cos(a) * 2.3, cz = tz + Math.sin(a) * 2.3;
      put(box(0.55, 0.1, 0.55, M.gold), cx, y + 0.62, cz, g);
      const back = box(0.55, 0.85, 0.12, M.gold);
      put(back, cx + Math.cos(a) * 0.26, y + 1.05, cz + Math.sin(a) * 0.26, g);
      back.rotation.y = -a;
    }
  });
}
{
  const g = layer('Mandir');
  const y = floorY(10);
  put(box(40, 0.15, 30, M.marble), 0, y + 0.08, 0, g);
  for (const [mx, mz] of [[-13, 7], [13, 7], [-13, -7], [13, -7]]) {
    const ml = new THREE.PointLight(0xffcf94, 11, 24, 1.9);
    ml.position.set(mx, y + 4.2, mz); g.add(ml);
  }
  // everything here must stay under 5.4 — the slab of the floor above starts there
  const t = new THREE.Group(); t.position.set(0, y, 2);
  const plinth = box(8.4, 0.6, 8.4, M.marble); plinth.position.y = 0.3; t.add(plinth);
  const step = box(9.6, 0.22, 9.6, M.marble); step.position.y = 0.11; t.add(step);

  for (const [px, pz] of [[-3.1, -3.1], [3.1, -3.1], [-3.1, 3.1], [3.1, 3.1]]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 2.0, 12), M.gold);
    pillar.position.set(px, 1.6, pz); t.add(pillar);
    const cap = box(0.85, 0.26, 0.85, M.gold);
    cap.position.set(px, 2.73, pz); t.add(cap);
  }
  // entablature
  const entab = box(7.6, 0.28, 7.6, M.marble); entab.position.y = 2.98; t.add(entab);

  // stepped shikhara — three tapering tiers topped by the kalash
  const tiers = [[3.2, 0.85, 3.55], [2.1, 0.7, 4.25], [1.1, 0.55, 4.85]];
  tiers.forEach(([r, h, cy], idx) => {
    const tier = new THREE.Mesh(new THREE.ConeGeometry(r, h, 4), M.gold);
    tier.position.y = cy; tier.rotation.y = Math.PI / 4;
    t.add(tier);
    if (idx < 2) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.72, 0.16, 4), M.marble);
      band.position.y = cy + h / 2 + 0.05; band.rotation.y = Math.PI / 4;
      t.add(band);
    }
  });
  const kalash = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), M.gold);
  kalash.position.y = 5.16; t.add(kalash);

  const shrine = box(2.3, 1.75, 2.3, new THREE.MeshStandardMaterial({ color: 0x5e1f14, roughness: 0.7 }));
  shrine.position.y = 1.48; t.add(shrine);
  const deity = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 10), M.warmGlow);
  deity.position.set(0, 1.7, 1.0); t.add(deity);
  const tl = new THREE.PointLight(0xffb45e, 30, 22, 1.8); tl.position.y = 2.2; t.add(tl);
  // diyas along the plinth edge
  for (let k = 0; k < 12; k++) {
    const a = k / 12 * Math.PI * 2;
    const diya = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), M.warmGlow);
    diya.position.set(Math.cos(a) * 3.9, 0.72, Math.sin(a) * 3.9); t.add(diya);
  }
  t.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.add(t);
}

/* ============================================================
   FLOOR 11 — POOL & SPA   |   FLOOR 12 — SNOW ROOM
   ============================================================ */
let waterMesh;
{
  const g = layer('Pool & Spa');
  const y = floorY(11);
  // raised pool deck: four strips around the basin opening
  const PX0 = POOL.x0, PX1 = POOL.x1, PZ0 = POOL.z0, PZ1 = POOL.z1;
  const DH = POOL.deck;                       // deck stands DH above the slab
  const deckMat = M.wood;
  put(box(20 + PX0, DH, 30, deckMat), (-20 + PX0) / 2, y + DH / 2, 0, g);
  put(box(20 - PX1, DH, 30, deckMat), (20 + PX1) / 2, y + DH / 2, 0, g);
  put(box(PX1 - PX0, DH, 15 - PZ1, deckMat), (PX0 + PX1) / 2, y + DH / 2, (15 + PZ1) / 2, g);
  put(box(PX1 - PX0, DH, 15 + PZ0, deckMat), (PX0 + PX1) / 2, y + DH / 2, (-15 + PZ0) / 2, g);

  // tiled basin, sitting on the slab and enclosed by the deck
  const tile = new THREE.MeshStandardMaterial({ color: 0x1f7fa6, roughness: 0.25, metalness: 0.1 });
  const cx = (PX0 + PX1) / 2, cz = (PZ0 + PZ1) / 2;
  const pw = PX1 - PX0, pd = PZ1 - PZ0;
  const wallH = DH - 0.12;
  put(box(pw, 0.12, pd, tile), cx, y + 0.06, cz, g);                    // basin floor
  put(box(pw, wallH, 0.22, tile), cx, y + 0.12 + wallH / 2, PZ0 + 0.11, g);
  put(box(pw, wallH, 0.22, tile), cx, y + 0.12 + wallH / 2, PZ1 - 0.11, g);
  put(box(0.22, wallH, pd, tile), PX0 + 0.11, y + 0.12 + wallH / 2, cz, g);
  put(box(0.22, wallH, pd, tile), PX1 - 0.11, y + 0.12 + wallH / 2, cz, g);

  // stone coping around the rim
  const cop = new THREE.MeshStandardMaterial({ color: 0xe9e2d4, roughness: 0.6 });
  put(box(pw + 1.4, 0.16, 0.7, cop), cx, y + DH + 0.08, PZ0 - 0.35, g);
  put(box(pw + 1.4, 0.16, 0.7, cop), cx, y + DH + 0.08, PZ1 + 0.35, g);
  put(box(0.7, 0.16, pd + 1.4, cop), PX0 - 0.35, y + DH + 0.08, cz, g);
  put(box(0.7, 0.16, pd + 1.4, cop), PX1 + 0.35, y + DH + 0.08, cz, g);

  waterMesh = box(pw - 0.44, 0.08, pd - 0.44, M.water);
  put(waterMesh, cx, y + DH - 0.3, cz, g, false);

  // steps down into the shallow end
  for (let st = 0; st < 3; st++) {
    put(box(3.2, 0.26, 0.85, tile), PX1 - 2.4, y + 0.25 + st * 0.3, PZ0 + 1.1 + st * 0.85, g);
  }
  // underwater lighting along the basin, plus warm deck wash
  for (const ux of [-10, -4, 2]) {
    const uw = new THREE.PointLight(0x5fe0ff, 22, 16, 1.6);
    uw.position.set(ux, y + 0.55, 0); g.add(uw);
  }
  for (const [ax, az] of [[11, -6], [11, 6], [-16, 0]]) {
    const amb = new THREE.PointLight(0xffd9a0, 13, 26, 1.8);
    amb.position.set(ax, y + 3.6, az); g.add(amb);
  }
  // deck-edge marker lights
  for (let k = 0; k < 8; k++) {
    const lx = POOL.x0 - 1.1 + k * ((POOL.x1 - POOL.x0 + 2.2) / 7);
    put(new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), M.warmGlow), lx, y + POOL.deck + 0.2, POOL.z1 + 1.3, g, false);
    put(new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), M.warmGlow), lx, y + POOL.deck + 0.2, POOL.z0 - 1.3, g, false);
  }
  // loungers + plants
  const DECK = y + POOL.deck;
  [[9, -4], [9, 0], [9, 4], [13, -2], [13, 2]].forEach(([lx, lz]) => {
    put(box(2.6, 0.32, 1, M.white), lx, DECK + 0.32, lz, g);
    const back = box(1, 0.32, 1, M.white);
    put(back, lx - 1.1, DECK + 0.66, lz, g); back.rotation.z = 0.6;
  });
  [[-15, -12], [-15, 12], [16, -12], [16, 12]].forEach(([px, pz]) => {
    put(new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.5, 1, 10), M.white), px, DECK + 0.5, pz, g);
    put(new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), M.leaf), px, DECK + 2, pz, g);
  });
}
let snowPts;
{
  const g = layer('Snow Room');
  const y = floorY(12);
  // warm lounge floor outside, so the cold chamber reads against it
  put(box(40, 0.15, 30, new THREE.MeshStandardMaterial({ color: 0x9c8f7d, roughness: 0.7 })), 0, y + 0.08, 0, g);

  const RX = -6, RW = 15, RD = 12, RH = 3.9;
  // dark slate interior — white snow needs something to fall against
  put(box(RW, 0.22, RD, new THREE.MeshStandardMaterial({ color: 0x2b3a4a, roughness: 0.55 })), RX, y + 0.2, 0, g);
  // back and side walls of the cold room
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x35485c, roughness: 0.6 });
  put(box(RW, RH, 0.3, wallMat), RX, y + RH / 2 + 0.3, -RD / 2, g);
  put(box(0.3, RH, RD, wallMat), RX - RW / 2, y + RH / 2 + 0.3, 0, g);
  // frosted glass front and side
  const room = box(RW, RH, RD, M.frost);
  put(room, RX, y + RH / 2 + 0.3, 0, g, false);
  // chilled ceiling — sits below the section cut so the chamber reads as enclosed
  put(box(RW + 0.4, 0.28, RD + 0.4, new THREE.MeshStandardMaterial({ color: 0x8fa6ba, roughness: 0.7 })),
      RX, y + RH + 0.44, 0, g);
  // chiller vents in the ceiling
  for (const vx of [-4, 0, 4]) {
    put(box(2.4, 0.12, 0.5, M.steel), RX + vx, y + RH + 0.24, 0, g, false);
  }

  // snow drifts banked against the walls
  [[-11, -4, 1.8], [-2.5, 3, 1.5], [-8, 4, 2.1], [-4, -3.5, 1.3]].forEach(([sx, sz, r]) => {
    const drift = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), M.white);
    drift.scale.y = 0.32; put(drift, sx, y + 0.32, sz, g);
  });
  // a thin snow layer over the whole chamber floor — cool grey so falling
  // flakes stay readable against it
  put(box(RW - 0.6, 0.1, RD - 0.6, new THREE.MeshStandardMaterial({ color: 0xbcd0e0, roughness: 0.8 })),
      RX, y + 0.36, 0, g);

  const cool = new THREE.PointLight(0x9fdcff, 13, 22, 1.8);
  cool.position.set(RX, y + RH - 0.5, 0); g.add(cool);
  const rim = new THREE.PointLight(0x4a8fe0, 9, 16, 1.9);
  rim.position.set(RX - 4, y + 1.2, -3); g.add(rim);

  // the button that makes it snow
  put(box(1.0, 1.3, 0.9, M.steel), 4, y + 0.65, 4, g);
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 14), M.red);
  btn.rotation.x = Math.PI / 2.4;
  put(btn, 4, y + 1.28, 3.6, g);

  // falling snow
  const N = 900;
  const pos = new Float32Array(N * 3);
  for (let k = 0; k < N; k++) {
    pos[k * 3]     = RX + (Math.random() - 0.5) * (RW - 1);
    pos[k * 3 + 1] = y + 0.45 + Math.random() * (RH - 0.25);
    pos[k * 3 + 2] = (Math.random() - 0.5) * (RD - 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  snowPts = new THREE.Points(geo, new THREE.PointsMaterial({
    color: 0xffffff, size: 0.26, transparent: true, opacity: 1,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  snowPts.userData = { yMin: y + 0.45, yMax: y + RH + 0.2 };
  g.add(snowPts);
}

/* ============================================================
   FLOORS 13-14 — HANGING GARDENS
   ============================================================ */
{
  const g = layer('Hanging Gardens');
  for (const f of [13, 14]) {
    const y = floorY(f);
    put(box(35, 0.2, 27, M.green), 0, y + 0.1, 0, g);
    // perimeter hedges
    put(box(34, 0.9, 0.9, M.leafDark), 0, y + 0.55, 12.8, g);
    put(box(34, 0.9, 0.9, M.leafDark), 0, y + 0.55, -12.8, g);
    // trees
    for (let k = 0; k < 9; k++) {
      const tx = -14 + (k % 3) * 14 + (Math.random() - 0.5) * 4;
      const tz = -8 + Math.floor(k / 3) * 8 + (Math.random() - 0.5) * 3;
      if (Math.abs(tx) < 7 && tz < -8) continue;
      put(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.6, 8), M.trunk), tx, y + 0.9, tz, g);
      put(new THREE.Mesh(new THREE.IcosahedronGeometry(1.5 + Math.random() * 0.7, 1), Math.random() < 0.5 ? M.leaf : M.leafDark), tx, y + 2.8, tz, g);
    }
    // pergola strip
    put(box(10, 0.2, 4, M.wood), 10, y + 3.4, 8, g);
    [[6, 6.5], [6, 9.5], [14, 6.5], [14, 9.5]].forEach(([px, pz]) =>
      put(box(0.3, 3.3, 0.3, M.wood), px, y + 1.75, pz, g));
  }
}

/* ============================================================
   FLOORS 15-25 — RESIDENCES + SKY LOUNGE (19-20)
   ============================================================ */
{
  const g = layer('Residences');
  for (let f = 15; f <= 25; f++) {
    const z = zoneOf(f); const y = floorY(f);
    if (f === 19 || f === 20) { // open sky lounge — sofas
      [[-8, 4], [0, -6], [8, 4], [-4, -2]].forEach(([sx, sz]) => {
        put(box(4, 0.9, 1.6, new THREE.MeshStandardMaterial({ color: 0xcbb69a, roughness: 0.8 })), sx + z.x, y + 0.45, sz, g);
      });
      continue;
    }
    // simple furnished hints: rugs, sofas, warm lamps
    put(box(z.w - 4, 0.1, z.d - 4, new THREE.MeshStandardMaterial({ color: 0xd9cdb8, roughness: 0.9 })), z.x, y + 0.06, 0, g, false);
    [[-10, 5], [8, -5]].forEach(([sx, sz]) => {
      put(box(3.6, 0.9, 1.5, new THREE.MeshStandardMaterial({ color: 0x8a7660, roughness: 0.8 })), sx + z.x, y + 0.45, sz, g);
    });
    [[-14, 9], [13, 9], [0, -7]].forEach(([lx, lz]) => {
      put(new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), M.warmGlow), lx + z.x, y + 2.2, lz, g, false);
      put(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), M.steel), lx + z.x, y + 1.1, lz, g, false);
    });
  }
}

/* ============================================================
   ROOF — 3 HELIPADS
   ============================================================ */
{
  const g = layer('Helipads (3)');
  function pad(x, y, z, r) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.5, 36), M.helipad);
    put(p, x, y + 0.25, z, g);
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * Math.PI * 2;
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), k % 2 ? M.warmGlow : M.red);
      put(lamp, x + Math.cos(a) * (r - 0.5), y + 0.6, z + Math.sin(a) * (r - 0.5), g, false);
    }
  }
  // main pad on the crown roof
  pad(0, TOP_Y + 0.3, 0, 8);

  // a helicopter sitting on it
  const heli = new THREE.Group();
  heli.position.set(0, TOP_Y + 0.55, 0);
  const shell = new THREE.MeshStandardMaterial({ color: 0x1c2733, roughness: 0.3, metalness: 0.6 });
  const fuselage = new THREE.Mesh(new THREE.SphereGeometry(1.5, 18, 14), shell);
  fuselage.scale.set(1.5, 0.92, 1);
  fuselage.position.y = 1.5; heli.add(fuselage);
  const glassNose = new THREE.Mesh(new THREE.SphereGeometry(1.05, 14, 12),
    new THREE.MeshPhysicalMaterial({ color: 0x88b6d8, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.65 }));
  glassNose.scale.set(1.1, 0.85, 0.95);
  glassNose.position.set(1.55, 1.65, 0); heli.add(glassNose);
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.14, 4.4, 12), shell);
  boom.rotation.z = Math.PI / 2; boom.position.set(-3.4, 1.75, 0); heli.add(boom);
  const fin = box(0.9, 1.5, 0.14, shell);
  fin.position.set(-5.3, 2.3, 0); heli.add(fin);
  // tail rotor
  const tailRotor = new THREE.Group();
  tailRotor.position.set(-5.4, 2.3, 0.22);
  for (let b = 0; b < 2; b++) {
    const blade = box(2.0, 0.1, 0.16, M.steel);
    blade.rotation.z = b * Math.PI / 2;
    tailRotor.add(blade);
  }
  heli.add(tailRotor);
  // main rotor
  const rotor = new THREE.Group();
  rotor.position.y = 3.1;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.5, 10), M.steel);
  rotor.add(hub);
  for (let b = 0; b < 4; b++) {
    const blade = box(11, 0.09, 0.5, M.steel);
    blade.rotation.y = b * Math.PI / 2;
    rotor.add(blade);
  }
  heli.add(rotor);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.2, 8), M.steel);
  mast.position.y = 2.7; heli.add(mast);
  // skids
  for (const sz of [-0.95, 0.95]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.4, 8), M.steel);
    skid.rotation.z = Math.PI / 2; skid.position.set(0.2, 0.12, sz); heli.add(skid);
    for (const sx of [-1.1, 1.3]) {
      const strutY = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.95, 6), M.steel);
      strutY.position.set(sx, 0.58, sz); heli.add(strutY);
    }
  }
  // nav lights
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), M.red);
  navR.position.set(-5.4, 3.0, 0); heli.add(navR);
  heli.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  heli.rotation.y = -0.5;
  g.add(heli);
  g.userData.rotor = rotor;
  g.userData.tailRotor = tailRotor;
  // two cantilevered side pads at floor 26 level
  for (const side of [-1, 1]) {
    const px = side * 24;
    const py = floorY(26);
    put(box(13, 0.7, 13, M.concrete), px, py - 0.35, 0, g);
    // struts to tower
    const strut = box(10, 0.5, 0.5, M.steel);
    put(strut, side * 18, py - 2.2, 0, g);
    strut.rotation.z = side * 0.32;
    const strut2 = strut.clone(); strut2.position.z = 4; g.add(strut2);
    const strut3 = strut.clone(); strut3.position.z = -4; g.add(strut3);
    pad(px, py, 0, 5.4);
  }
}

/* ============================================================
   LABELS
   ============================================================ */
{
  const g = layer('Labels');
  function label(text, y) {
    const c = document.createElement('canvas'); c.width = 640; c.height = 110;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(8,12,20,0.82)';
    ctx.beginPath(); ctx.roundRect(4, 4, 632, 102, 26); ctx.fill();
    ctx.strokeStyle = 'rgba(245,185,66,0.7)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#f5e9d0'; ctx.font = '600 44px Segoe UI, Arial';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 320, 57);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    spr.scale.set(26, 4.5, 1);
    spr.position.set(38, y, 6);
    g.add(spr);
  }
  label('P1–P6 · Parking · 168+ Cars', floorY(3) + H);
  label('Car Service Floor', floorY(7) + H / 2);
  label('Private Cinema · 50 Seats', floorY(8) + H / 2);
  label('Grand Ballroom', floorY(9) + H / 2);
  label('Mandir', floorY(10) + H / 2);
  label('Pool & Spa', floorY(11) + H / 2);
  label('Snow Room ❄', floorY(12) + H / 2);
  label('Hanging Gardens', floorY(13) + H);
  label('Residences', floorY(20));
  label('3 Helipads', TOP_Y + 4);
}

/* ============================================================
   CITY CONTEXT — ground, roads, neighbour towers
   ============================================================ */
const cityMats = [];
{
  const g = layer('City');
  const ground = new THREE.Mesh(new THREE.CircleGeometry(620, 64),
    new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -2;
  ground.receiveShadow = true; g.add(ground);
  // roads
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x2e3136, roughness: 0.9 });
  const r1 = box(16, 0.2, 1000, roadMat); put(r1, 45, -1.85, 0, g, false); r1.receiveShadow = true;
  const r2 = box(1000, 0.2, 16, roadMat); put(r2, 0, -1.85, -60, g, false); r2.receiveShadow = true;
  // neighbour buildings
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 42; k++) {
    const a = rand() * Math.PI * 2;
    const dist = 130 + rand() * 320;
    const bw = 14 + rand() * 22, bh = 18 + rand() * 70, bd = 14 + rand() * 22;
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color().setHSL(0.08 + rand() * 0.06, 0.12, 0.24 + rand() * 0.16),
      roughness: 0.9, emissive: 0xffc873, emissiveMap: windowTex, emissiveIntensity: 0,
    });
    cityMats.push(mat);
    const b = box(bw, bh, bd, mat);
    put(b, Math.cos(a) * dist, bh / 2 - 2, Math.sin(a) * dist, g);
  }
}

/* ============================================================
   SECTION CUT — horizontal clipping plane for floor cutaways
   visible where  -y + constant > 0   →   y < constant
   ============================================================ */
const NO_CUT = 260; // above everything in the tower (top ≈ 168) so it clips nothing
const cutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), NO_CUT);
// apply to every material inside the tower (city + labels stay whole)
{
  const seen = new Set();
  Object.entries(layers).forEach(([name, grp]) => {
    if (name === 'City' || name === 'Labels') return;
    grp.traverse(o => {
      if (!o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(m => {
        if (seen.has(m.uuid)) return;
        seen.add(m.uuid);
        m.clippingPlanes = [cutPlane];
        m.clipShadows = true;
      });
    });
  });
}
// point lights belonging to clipped-away floors must switch off with their geometry
const cutLights = [];
Object.entries(layers).forEach(([name, grp]) => {
  if (name === 'City' || name === 'Labels') return;
  grp.traverse(o => {
    if (o.isPointLight) {
      const wp = new THREE.Vector3();
      o.getWorldPosition(wp);
      cutLights.push({ light: o, y: wp.y, base: o.intensity });
    }
  });
});

// every material that receives the IBL — dimmed at night (r160 has no
// Scene.environmentIntensity, so it must be scaled per material)
const allMats = [];
{
  const seen = new Set();
  scene.traverse(o => {
    if (!o.material) return;
    (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
      if (seen.has(m.uuid) || m.envMapIntensity === undefined) return;
      seen.add(m.uuid);
      allMats.push(m);
    });
  });
}

let cutTarget = NO_CUT;
// rooms opened by a cutaway have no daylight of their own — lift the ambient,
// and fade the near glass wall back so it stops glowing in front of the subject
function applyInteriorFill() {
  const inside = cutTarget !== NO_CUT;
  hemi.intensity = hemiBase + (inside ? 0.55 : 0);
  fillMoon.intensity = moonBase + (inside ? 0.35 : 0);
  M.glass.emissiveIntensity = inside ? glassEmissiveBase * 0.22 : glassEmissiveBase;
  M.glass.opacity = inside ? 0.14 : glassOpacityBase;
}
function setCut(y) {
  cutTarget = (y === null || y === undefined) ? NO_CUT : y;
  applyInteriorFill();
}

/* ============================================================
   DAY / NIGHT
   ============================================================ */
let isNight = false;
const fogDay = new THREE.Color(0xc3d6e4);
const fogNight = new THREE.Color(0x0c1220);
let hemiBase = 0.85, moonBase = 0, glassEmissiveBase = 0, glassOpacityBase = 0.46;
function setNight(on) {
  isNight = on;
  scene.background = on ? skyNightTex : skyDayTex;
  allMats.forEach(m => { m.envMapIntensity = on ? 0.14 : 1.0; });
  scene.fog = new THREE.Fog(on ? fogNight : fogDay, 220, 780);
  sun.intensity = on ? 0 : 2.0;
  moonBase = on ? 0.26 : 0;
  hemiBase = on ? 0.13 : 0.85;
  fillMoon.intensity = moonBase;
  applyInteriorFill();
  glassEmissiveBase = on ? 2.2 : 0;
  glassOpacityBase = on ? 0.68 : 0.46;
  cityMats.forEach(m => m.emissiveIntensity = on ? 0.72 : 0);
  document.getElementById('btn-night').classList.toggle('on', on);
  document.getElementById('btn-night').textContent = on ? '☀️ Day' : '🌙 Night';
}
setNight(true);

/* ============================================================
   CAMERA FLY-TO
   ============================================================ */
let flight = null;
function flyTo(pos, target, dur = 2.2) {
  flight = {
    t: 0, dur,
    p0: camera.position.clone(), p1: new THREE.Vector3(...pos),
    t0: controls.target.clone(), t1: new THREE.Vector3(...target),
  };
}
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/* ============================================================
   SCRIPT SCENES
   ============================================================ */
const SCENES = [
  {
    title: 'Intro — Antilla', num: 1,
    caption: 'Mumbai mein ek ghar aisa hai jise chalane ke liye <span class="hi">ek chhote sheher jitni bijli</span> chahiye — <span class="hi">Antilla</span>, poore <span class="hi">27 floors</span>.',
    cam: [170, 120, 210], target: [0, 78, 0],
    facade: true, night: true, rotate: true, cut: null,
  },
  {
    title: '6 Floors — Sirf Gaadiyan', num: 2,
    caption: 'Sabse neeche ke <span class="hi">6 floors sirf gaadiyon ke liye</span> — jahaan <span class="hi">168 se zyada cars</span> khadi ho sakti hain.',
    cam: [56, 26, 62], target: [0, 12, 0],
    facade: false, night: true, rotate: false, cut: floorY(7) - 0.8,
  },
  {
    title: 'Car Service Floor', num: 3,
    caption: 'Aur ek <span class="hi">poora floor sirf car service</span> ke liye.',
    cam: [23, 46, 26], target: [0, 37.5, 1],
    facade: true, night: true, rotate: false, cut: floorY(8) - 0.8,
  },
  {
    title: 'Private Cinema — 50 Seats', num: 4,
    caption: 'Upar ek <span class="hi">50 seats ka private cinema</span> hai…',
    cam: [30, 57, 28], target: [-4, 43.5, 0],
    facade: true, night: true, rotate: false, cut: floorY(9) - 0.8,
  },
  {
    title: 'Grand Ballroom', num: 5,
    caption: '…ek <span class="hi">ballroom</span>, jahaan chandeliers ke neeche poori mehfil sajti hai…',
    cam: [28, 63, 30], target: [0, 49.5, 0],
    facade: true, night: true, rotate: false, cut: floorY(10) - 0.8,
  },
  {
    title: 'Mandir', num: 6,
    caption: '…aur ghar ke beech ek <span class="hi">mandir</span>.',
    cam: [21, 65, 25], target: [0, 56, 2],
    facade: true, night: true, rotate: false, cut: floorY(11) - 0.8,
  },
  {
    title: 'Swimming Pool', num: 7,
    caption: 'Ek <span class="hi">swimming pool</span>…',
    cam: [24, 69, 25], target: [-4, 61, 0],
    facade: true, night: true, rotate: false, cut: floorY(12) - 0.8,
  },
  {
    title: 'Snow Room ❄', num: 8,
    caption: '…aur ek aisa room jahaan <span class="hi">button dabao</span> toh Mumbai ki garmi mein bhi <span class="hi">asli barf girti hai</span>.',
    cam: [15, 71.6, 20], target: [-6, 68.3, 0],
    facade: true, night: true, rotate: false, cut: floorY(13) - 0.8,
  },
  {
    title: 'Chhat pe 3 Helipads', num: 9,
    caption: 'Chhat pe ek nahi — <span class="hi">teen helipad</span> hain.',
    cam: [6, 212, 104], target: [0, 152, 0],
    facade: true, night: true, rotate: false, cut: null,
  },
  {
    title: '₹17,000 Crore', num: 10,
    caption: 'Iss ghar ki keemat hai bas… <span class="hi">₹17,000 crore rupees</span>.',
    cam: [230, 130, 260], target: [0, 80, 0],
    facade: true, night: true, rotate: true, cut: null, price: true,
  },
];

/* ============================================================
   UI WIRING
   ============================================================ */
const scenesPanel = document.getElementById('scenes');
const layersPanel = document.getElementById('layers');
const captionEl = document.getElementById('caption-inner');
const priceEl = document.getElementById('price-overlay');
let activeSceneBtn = null;

SCENES.forEach((s, idx) => {
  const b = document.createElement('button');
  b.className = 'scene-btn';
  b.innerHTML = `<span class="num">${s.num}</span><span>${s.title}</span>`;
  b.onclick = () => activateScene(idx, b);
  scenesPanel.appendChild(b);
});

const layerChecks = {};
Object.keys(layers).forEach(name => {
  const lb = document.createElement('label');
  const cb = document.createElement('input');
  cb.type = 'checkbox'; cb.checked = true;
  cb.onchange = () => { layers[name].visible = cb.checked; syncFacadeBtn(); };
  lb.appendChild(cb); lb.appendChild(document.createTextNode(name));
  layersPanel.appendChild(lb);
  layerChecks[name] = cb;
});

function setLayer(name, vis) {
  if (!layers[name]) return;
  layers[name].visible = vis;
  layerChecks[name].checked = vis;
}
function syncFacadeBtn() {
  document.getElementById('btn-facade').classList.toggle('on', layers['Facade'].visible);
}

function activateScene(idx, btn) {
  const s = SCENES[idx];
  if (activeSceneBtn) activeSceneBtn.classList.remove('active');
  activeSceneBtn = btn; btn.classList.add('active');
  flyTo(s.cam, s.target);
  setCut(s.cut);
  setLayer('Facade', s.facade);
  syncFacadeBtn();
  if (s.night !== undefined) setNight(s.night);
  controls.autoRotate = !!s.rotate;
  document.getElementById('btn-rotate').classList.toggle('on', !!s.rotate);
  priceEl.classList.toggle('show', !!s.price);
  captionEl.classList.remove('show');
  setTimeout(() => { captionEl.innerHTML = s.caption; captionEl.classList.add('show'); }, 350);
}

document.getElementById('btn-facade').onclick = () => {
  setLayer('Facade', !layers['Facade'].visible); syncFacadeBtn();
};
document.getElementById('btn-labels').onclick = e => {
  setLayer('Labels', !layers['Labels'].visible);
  e.target.classList.toggle('on', layers['Labels'].visible);
};
document.getElementById('btn-rotate').onclick = e => {
  controls.autoRotate = !controls.autoRotate;
  e.target.classList.toggle('on', controls.autoRotate);
};
document.getElementById('btn-night').onclick = () => setNight(!isNight);
document.getElementById('btn-labels').classList.add('on');
syncFacadeBtn();

controls.addEventListener('start', () => {
  if (flight) flight = null; // user grabbed the camera — cancel flight
});

// ---- keyboard shortcuts ----
const sceneBtns = () => scenesPanel.querySelectorAll('.scene-btn');
let currentScene = 0;
function goScene(i) {
  const btns = sceneBtns();
  currentScene = (i + SCENES.length) % SCENES.length;
  activateScene(currentScene, btns[currentScene]);
  btns[currentScene].scrollIntoView({ block: 'nearest' });
}
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  // some embedded browsers deliver an empty e.key, so fall back to e.code
  const code = e.code || '';
  const k = (e.key || '').toLowerCase() || code.replace(/^(Key|Digit)/, '').toLowerCase();
  const digit = /^Digit(\d)$/.exec(code);
  const num = /^[0-9]$/.test(e.key) ? e.key : (digit ? digit[1] : null);

  if (k === 'h') document.body.classList.toggle('hide-ui');
  else if (k === 'f') { setLayer('Facade', !layers['Facade'].visible); syncFacadeBtn(); }
  else if (k === 'n') setNight(!isNight);
  else if (k === 'l') { setLayer('Labels', !layers['Labels'].visible);
                        document.getElementById('btn-labels').classList.toggle('on', layers['Labels'].visible); }
  else if (k === 'r') { controls.autoRotate = !controls.autoRotate;
                        document.getElementById('btn-rotate').classList.toggle('on', controls.autoRotate); }
  else if (code === 'ArrowRight' || code === 'Space' || e.key === 'ArrowRight' || e.key === ' ') {
    e.preventDefault(); goScene(currentScene + 1);
  }
  else if (code === 'ArrowLeft' || e.key === 'ArrowLeft') goScene(currentScene - 1);
  else if (num !== null) goScene(num === '0' ? 9 : +num - 1);
});

// keep currentScene in sync when a button is clicked directly
scenesPanel.querySelectorAll('.scene-btn').forEach((b, i) => {
  b.addEventListener('click', () => { currentScene = i; });
});

// kick off with intro scene
activateScene(0, scenesPanel.querySelectorAll('.scene-btn')[0]);

/* ============================================================
   LOOP
   ============================================================ */
controls.autoRotateSpeed = 0.8;
const clock = new THREE.Clock();

function stepScene(dt, t) {
  // camera flight
  if (flight) {
    flight.t += dt / flight.dur;
    const k = ease(Math.min(flight.t, 1));
    camera.position.lerpVectors(flight.p0, flight.p1, k);
    controls.target.lerpVectors(flight.t0, flight.t1, k);
    if (flight.t >= 1) flight = null;
  }

  // section cut easing
  cutPlane.constant += (cutTarget - cutPlane.constant) * Math.min(1, dt * 4);
  if (Math.abs(cutTarget - cutPlane.constant) < 0.05) cutPlane.constant = cutTarget;
  cutLights.forEach(l => { l.light.intensity = l.y > cutPlane.constant ? 0 : l.base; });

  // snow fall
  if (snowPts.parent.visible) {
    const pos = snowPts.geometry.attributes.position;
    const { yMin, yMax } = snowPts.userData;
    for (let k = 0; k < pos.count; k++) {
      let y = pos.getY(k) - dt * (0.8 + (k % 5) * 0.18);
      if (y < yMin) y = yMax;
      pos.setY(k, y);
      pos.setX(k, pos.getX(k) + Math.sin(t * 2 + k) * 0.002);
    }
    pos.needsUpdate = true;
  }

  // helicopter rotors
  const hg = layers['Helipads (3)'];
  if (hg.visible && hg.userData.rotor) {
    hg.userData.rotor.rotation.y += dt * 3.2;
    hg.userData.tailRotor.rotation.x += dt * 9;
  }

  // drifting ripples
  waterNormalTex.offset.x = t * 0.035;
  waterNormalTex.offset.y = Math.sin(t * 0.4) * 0.05;
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  stepScene(dt, clock.elapsedTime);
  controls.update();
  renderer.render(scene, camera);
}
if (!FILM_MODE) animate();

// debug / power-user handle
window.ANTILIA = { scene, camera, controls, renderer, layers, cutPlane, setCut, setNight,
                   flyTo, stepScene, SCENES, M, floorY, H, NO_CUT, THREE };

addEventListener('resize', () => {
  if (FILM_MODE) return;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
