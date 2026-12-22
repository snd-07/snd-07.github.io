import * as THREE from 'three';

// FVモチーフの共通部分
// （描画・カメラ・ライト・動きの周期・マウスで傾く・画面外で止める・動きを減らす設定への対応）

// モチーフの色（無彩色＋アクセント）
export const ORANGE = '#FF6414';
export const YELLOW = '#FFC61A';
export const TEAL = '#00B39A';
export const WHITE = '#FFFFFF';
export const GRAY_LIGHT = '#E4E4E4';
export const GRAY = '#BDBDBD';
export const CHARCOAL = '#2B2B2B';

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

// 最後に少しだけ行き過ぎて戻る＝カチッと止まる感じ（整理するとき）
export const easeOutBack = (x: number, c1 = 1.4) => {
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

// ゆっくり動き出してゆっくり止まる（ほどけるとき）
export const easeInOutCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

// 見た目を毎回同じにするための固定シード乱数
export function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 1サイクルの長さ（ms）: 散らかったまま → 整理する → 整理されたまま → ほどける
export type Timing = { holdScatter: number; gather: number; holdAlign: number; release: number };

function gatherAt(t: number, tm: Timing) {
  if (t < tm.holdScatter) return 0;
  if (t < tm.holdScatter + tm.gather) return (t - tm.holdScatter) / tm.gather;
  if (t < tm.holdScatter + tm.gather + tm.holdAlign) return 1;
  return 1 - (t - tm.holdScatter - tm.gather - tm.holdAlign) / tm.release;
}

// 角丸の直方体。角の近くに頂点を集めてから「内側の箱＋半径rの球面」に押し出し、
// 法線も球面の向きから直接決めるので、面のつなぎ目に筋が出ない
export function createRoundedBox(w: number, h: number, d: number, radius: number, segments = 20) {
  const geometry = new THREE.BoxGeometry(1, 1, 1, segments, segments, segments);
  const pos = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const half = [w / 2, h / 2, d / 2];
  const r = Math.min(radius, ...half);
  const flatShare = 0.4; // 平らな部分に使う頂点の割合（残りを角の丸みに使う）
  const v = new THREE.Vector3();
  const core = new THREE.Vector3();
  const n = new THREE.Vector3();
  const c = [0, 0, 0];

  for (let i = 0; i < pos.count; i++) {
    for (let k = 0; k < 3; k++) {
      const t = pos.getComponent(i, k) * 2;
      const flat = (half[k] - r) / half[k];
      const a = Math.abs(t);
      const m = a <= flatShare ? (a / flatShare) * flat : flat + ((a - flatShare) / (1 - flatShare)) * (1 - flat);
      c[k] = Math.sign(t) * m * half[k];
    }
    v.set(c[0], c[1], c[2]);
    core.set(
      THREE.MathUtils.clamp(v.x, -(half[0] - r), half[0] - r),
      THREE.MathUtils.clamp(v.y, -(half[1] - r), half[1] - r),
      THREE.MathUtils.clamp(v.z, -(half[2] - r), half[2] - r),
    );
    n.subVectors(v, core).normalize();
    v.copy(core).addScaledVector(n, r);
    pos.setXYZ(i, v.x, v.y, v.z);
    normal.setXYZ(i, n.x, n.y, n.z);
  }

  pos.needsUpdate = true;
  normal.needsUpdate = true;
  return geometry;
}

const materialCache = new Map<string, THREE.MeshStandardMaterial>();
export function matte(color: string) {
  let m = materialCache.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0 });
    materialCache.set(color, m);
  }
  return m;
}

// 散らかった位置・向き・大きさ → 整理された位置へ動くパーツ
export type Piece = {
  obj: THREE.Object3D;
  aligned: THREE.Vector3;
  scattered: THREE.Vector3;
  scatterRot: THREE.Vector3;
  messyScale: number;
  delay: number; // 0〜maxDelay。小さいものから先に整理される
  phase: number;
};

export type MotifState = {
  time: number;
  dt: number;
  gather: number; // 0: 散らかっている 〜 1: 整理された
  releasing: boolean; // ほどけている途中か
  cycleTime: number; // 1サイクルの中の経過時間（ms）
  timing: Timing;
};

export function progress(gather: number, delay: number, maxDelay: number, releasing: boolean) {
  const x = clamp01((gather - delay) / (1 - maxDelay));
  return releasing ? easeInOutCubic(x) : easeOutBack(x);
}

export function updatePieces(pieces: Piece[], state: MotifState, maxDelay: number) {
  const s = state.time / 1000;
  for (const b of pieces) {
    const p = progress(state.gather, b.delay, maxDelay, state.releasing);
    const free = 1 - p;
    const drift = Math.max(free, 0);
    b.obj.position.lerpVectors(b.scattered, b.aligned, p);
    b.obj.position.y += drift * 0.06 * Math.sin(s * 0.9 + b.phase);
    b.obj.rotation.set(
      free * b.scatterRot.x + drift * 0.04 * Math.sin(s * 0.7 + b.phase),
      free * b.scatterRot.y,
      free * b.scatterRot.z,
    );
    b.obj.scale.setScalar(b.messyScale + (1 - b.messyScale) * p);
  }
}

export type MotifInstance = {
  update(state: MotifState): void;
  resize?(width: number, height: number): void;
};

export type MotifDef = {
  fitRadius: number; // 枠に収めたい半径（シーンの単位）
  timing: Timing;
  messyRotation: [number, number, number]; // 散らかっているときの全体の向き
  alignedRotation: [number, number, number]; // 整理されたときの全体の向き
  build(group: THREE.Group, rand: () => number): MotifInstance;
};

export function runMotif(root: HTMLElement, canvas: HTMLCanvasElement, def: MotifDef) {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tm = def.timing;
  const cycle = tm.holdScatter + tm.gather + tm.holdAlign + tm.release;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

  // 色がにごらないよう、影側の光も白に近づけて全体を明るめに。明暗は主光源でつける
  scene.add(new THREE.HemisphereLight(0xffffff, 0xe8ecf2, 1.9));
  const key = new THREE.DirectionalLight(0xffffff, 1.9);
  key.position.set(4, 6, 5);
  scene.add(key);

  const outer = new THREE.Group();
  const inner = new THREE.Group();
  outer.add(inner);
  scene.add(outer);
  const motif = def.build(inner, mulberry32(7));

  let time = 0;
  let hover = 0;
  let hovering = false;
  let prevGather = 0;
  let releasing = false;
  let view = reduceMotion ? 1 : 0; // 全体の向き用に、gatherをなめらかにしたもの
  const pointer = new THREE.Vector2();
  const tilt = new THREE.Vector2();

  function update(dt: number) {
    time += dt;
    hover += ((hovering ? 1 : 0) - hover) * Math.min(1, dt / 300);
    const cycleTime = time % cycle;
    const gather = reduceMotion ? 1 : Math.max(gatherAt(cycleTime, tm), hover);
    if (gather < prevGather - 1e-6) releasing = true;
    else if (gather > prevGather + 1e-6) releasing = false;
    prevGather = gather;

    motif.update({ time, dt, gather, releasing, cycleTime, timing: tm });

    // 散らかっているときは斜めから、整理されると少し正面を向く
    view += (gather - view) * Math.min(1, dt / 600);
    tilt.lerp(pointer, Math.min(1, dt / 400));
    const [mx, my, mz] = def.messyRotation;
    const [ax, ay, az] = def.alignedRotation;
    outer.rotation.set(
      mx + (ax - mx) * view + tilt.y * 0.12,
      my + (ay - my) * view + tilt.x * 0.2,
      mz + (az - mz) * view,
    );
  }

  const render = () => renderer.render(scene, camera);

  // キャンバスは枠（root）より大きく広げてあり、はみ出して描ける。
  // 見た目の大きさは枠に合わせたいので、広げた倍率の分だけカメラを引く
  function resize() {
    const box = root.getBoundingClientRect();
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height || !box.height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    const overflow = height / box.height;
    camera.position.set(0, 0, (def.fitRadius / Math.sin(Math.min(vFov, hFov) / 2)) * overflow);
    camera.updateProjectionMatrix();
    motif.resize?.(width, height);
    if (reduceMotion) render();
  }

  new ResizeObserver(resize).observe(root);
  resize();
  update(0);
  render();
  root.classList.add('is-ready');

  if (reduceMotion) return;

  root.addEventListener('pointerenter', () => (hovering = true));
  root.addEventListener('pointerleave', () => (hovering = false));
  window.addEventListener(
    'pointermove',
    (e) => pointer.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1),
    { passive: true },
  );

  // 画面外・タブ非表示のときは止める
  let visible = true;
  let raf = 0;
  let last = 0;
  const loop = (now: number) => {
    const dt = last ? Math.min(now - last, 100) : 16;
    last = now;
    update(dt);
    render();
    raf = requestAnimationFrame(loop);
  };
  const setRunning = (run: boolean) => {
    if (run && !raf) {
      last = 0;
      raf = requestAnimationFrame(loop);
    } else if (!run && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    setRunning(visible && !document.hidden);
  }).observe(root);
  document.addEventListener('visibilitychange', () => setRunning(visible && !document.hidden));
}
