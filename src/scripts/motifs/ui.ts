import * as THREE from 'three';
import {
  CHARCOAL,
  GRAY,
  GRAY_LIGHT,
  ORANGE,
  TEAL,
  WHITE,
  YELLOW,
  clamp01,
  createRoundedBox,
  easeInOutCubic,
  matte,
  runMotif,
  updatePieces,
  type Piece,
} from './runtime';

const THICKNESS = 0.12;
const START_DELAY = 0.12;
const MAX_DELAY = 0.55;

const PLATE_W = 4.3;
const PLATE_H = 3.6;
const PLATE_Y = 0.13;
const BAR_H = 0.24;
const BAR_Y = PLATE_Y + PLATE_H / 2 - BAR_H / 2 - 0.03;
const BUTTON_PRESS_AT = 600;
const BUTTON_PRESS = 360;

const RECTS: [number, number, number, number][] = [
  [0, 1.3, 4.0, 0.28],
  [-0.775, 0.55, 2.45, 1.0],
  [1.275, 0.55, 1.45, 1.0],
  [-1.3, -0.2, 1.4, 0.14],
  [-1.4, -0.42, 1.2, 0.07],
  [-1.35, -0.58, 1.3, 0.07],
  [0.65, -0.4, 0.9, 0.32],
  [-1.35, -1.15, 1.3, 0.7],
  [0, -1.15, 1.3, 0.7],
  [1.35, -1.15, 1.3, 0.7],
];

const COLORS = {
  pieces: [CHARCOAL, GRAY_LIGHT, WHITE, CHARCOAL, GRAY, GRAY, ORANGE, WHITE, TEAL, YELLOW],
  plate: WHITE,
};

const BUTTON_INDEX = 6;

const LAYOUTS: [number, number][][] = [
  RECTS.map(([x, y]) => [x, y]),
  [
    [0, 1.3],
    [0.775, 0.55],
    [-1.275, 0.55],
    [-1.3, -0.95],
    [-1.4, -1.17],
    [-1.35, -1.33],
    [1.4, -1.15],
    [-1.35, -0.35],
    [0, -0.35],
    [1.35, -0.35],
  ],
  [
    [0, 1.3],
    [-0.775, -0.25],
    [1.275, -0.25],
    [0, 0.98],
    [0, 0.79],
    [0, 0.65],
    [0, 0.42],
    [-1.35, -1.2],
    [0, -1.2],
    [1.35, -1.2],
  ],
];
const LAYOUT_SEQUENCE = [1, 2, 0];
const FIRST_HOLD = 1000;
const MOVE = 700;
const STAGGER = 30;
const LAYOUT_HOLD = 1300;
const STEP = MOVE + STAGGER * (RECTS.length - 1) + LAYOUT_HOLD;
const HOLD_ALIGN = FIRST_HOLD + LAYOUT_SEQUENCE.length * STEP;

function layoutPosition(i: number, t: number): [number, number, number] {
  let from = 0;
  let rest = t - FIRST_HOLD;
  for (const to of LAYOUT_SEQUENCE) {
    if (rest < STEP - LAYOUT_HOLD) {
      const k = easeInOutCubic(clamp01((rest - STAGGER * i) / MOVE));
      const [ax, ay] = LAYOUTS[from][i];
      const [bx, by] = LAYOUTS[to][i];
      return [ax + (bx - ax) * k, ay + (by - ay) * k, 0.2 * Math.sin(Math.PI * k)];
    }
    rest -= STEP;
    from = to;
    if (rest < 0) break;
  }
  const [x, y] = LAYOUTS[from][i];
  return [x, y, 0];
}

const FACE_Z = THICKNESS / 2 + 0.003;

function roundedRect(w: number, h: number, radius: number) {
  const r = Math.min(radius, w / 2, h / 2);
  const x = -w / 2;
  const y = -h / 2;
  const shape = new THREE.Shape();
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(x + w, y + h - r);
  shape.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  shape.lineTo(x + r, y + h);
  shape.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(x, y + r);
  shape.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return shape;
}

function addFlat(parent: THREE.Object3D, shape: THREE.Shape, color: string, x: number, y: number) {
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape, 12), matte(color));
  mesh.position.set(x, y, FACE_Z);
  parent.add(mesh);
}

function addRect(parent: THREE.Object3D, w: number, h: number, r: number, color: string, x: number, y: number) {
  addFlat(parent, roundedRect(w, h, r), color, x, y);
}

function addLine(parent: THREE.Object3D, w: number, color: string, x: number, y: number, h = 0.05) {
  addRect(parent, w, h, h / 2, color, x, y);
}

function addCircle(parent: THREE.Object3D, r: number, color: string, x: number, y: number) {
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(r, 32), matte(color));
  mesh.position.set(x, y, FACE_Z);
  parent.add(mesh);
}

function addTriangle(parent: THREE.Object3D, points: [number, number][], color: string) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  addFlat(parent, shape, color, 0, 0);
}

function createPillBase(w: number, h: number) {
  const geometry = new THREE.ExtrudeGeometry(roundedRect(w, h, h / 2), {
    depth: THICKNESS,
    bevelEnabled: false,
    curveSegments: 16,
  });
  geometry.translate(0, 0, -THICKNESS / 2);
  return geometry;
}

const DETAILS: ((g: THREE.Object3D, w: number, h: number) => void)[] = [
  (g, w) => {
    addRect(g, 0.16, 0.16, 0.04, WHITE, -w / 2 + 0.22, 0);
    addRect(g, 0.4, 0.15, 0.075, WHITE, w / 2 - 0.32, 0);
  },
  (g) => {
    addTriangle(g, [[-0.7, -0.38], [0, 0.18], [0.7, -0.38]], GRAY);
    addCircle(g, 0.13, WHITE, 0.6, 0.22);
  },
  (g) => {
    addCircle(g, 0.16, GRAY_LIGHT, 0, 0.18);
    addLine(g, 0.8, GRAY_LIGHT, 0, -0.16, 0.08);
    addLine(g, 0.5, GRAY_LIGHT, 0, -0.3, 0.06);
  },
  () => {},
  () => {},
  () => {},
  (g) => {
    addLine(g, 0.4, WHITE, 0, 0, 0.06);
  },
  ...[GRAY_LIGHT, WHITE, WHITE].map((thumb) => (g: THREE.Object3D, w: number) => {
    addRect(g, w - 0.14, 0.38, 0.04, thumb, 0, 0.1);
  }),
];

export function mountHeroMotif(root: HTMLElement, canvas: HTMLCanvasElement) {
  runMotif(root, canvas, {
    fitRadius: 2.9,
    timing: { holdScatter: 800, gather: 2000, holdAlign: HOLD_ALIGN, release: 1800 },
    messyRotation: [-0.42, -0.62, -0.06],
    alignedRotation: [-0.18, -0.28, 0],
    build(group, rand) {
      const colors = COLORS;

      const pieces: Piece[] = RECTS.map(([cx, cy, w, h], i) => {
        const mesh = new THREE.Group();
        const baseGeometry = i === BUTTON_INDEX ? createPillBase(w, h) : createRoundedBox(w, h, THICKNESS, 0.04);
        mesh.add(new THREE.Mesh(baseGeometry, matte(colors.pieces[i])));
        DETAILS[i](mesh, w, h);
        group.add(mesh);
        const aligned = new THREE.Vector3(cx, cy, 0);
        const scattered = aligned
          .clone()
          .multiplyScalar(1.25)
          .add(new THREE.Vector3((rand() - 0.5) * 1.6, (rand() - 0.5) * 1.2, 0.25 + rand() * 1.0));
        const scatterRot = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.9);
        const messyScale = 0.75 + rand() * 0.45;
        const reach = messyScale * ((w / 2) * Math.abs(Math.sin(scatterRot.y)) + (h / 2) * Math.abs(Math.sin(scatterRot.x)));
        scattered.z = Math.max(scattered.z, 0.15 + reach);
        return {
          obj: mesh,
          aligned,
          scattered,
          scatterRot,
          messyScale,
          delay: START_DELAY + (i / (RECTS.length - 1)) * (MAX_DELAY - START_DELAY),
          phase: rand() * Math.PI * 2,
        };
      });

      const plate = new THREE.Mesh(createRoundedBox(PLATE_W, PLATE_H, 0.06, 0.04), matte(colors.plate));
      plate.position.set(0, PLATE_Y, -0.12);
      group.add(plate);

      const bar = new THREE.Mesh(createRoundedBox(PLATE_W - 0.12, BAR_H, 0.02, 0.01), matte(GRAY_LIGHT));
      bar.position.set(0, BAR_Y, -0.08);
      group.add(bar);

      const dotGeometry = new THREE.CircleGeometry(0.045, 24);
      [ORANGE, YELLOW, TEAL].forEach((color, i) => {
        const dot = new THREE.Mesh(dotGeometry, matte(color));
        dot.position.set(-PLATE_W / 2 + 0.22 + i * 0.15, BAR_Y, -0.065);
        group.add(dot);
      });

      const button = pieces[BUTTON_INDEX].obj;

      return {
        update(state) {
          updatePieces(pieces, state, MAX_DELAY);
          pieces.forEach((b) => {
            b.obj.position.z = Math.max(b.obj.position.z, 0);
          });

          const { holdScatter, gather } = state.timing;
          const alignedTime = state.cycleTime - holdScatter - gather;
          if (state.gather >= 1 && !state.releasing && alignedTime > FIRST_HOLD) {
            pieces.forEach((b, i) => {
              const [x, y, z] = layoutPosition(i, alignedTime);
              b.obj.position.set(x, y, z);
            });
          }

          const t = (state.cycleTime - holdScatter - gather - BUTTON_PRESS_AT) / BUTTON_PRESS;
          if (state.gather >= 1 && t > 0 && t < 1) {
            button.position.z -= 0.07 * Math.sin(Math.PI * t);
          }
        },
      };
    },
  });
}
