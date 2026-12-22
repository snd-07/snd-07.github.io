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
  easeOutBack,
  matte,
  runMotif,
  updatePieces,
  type Piece,
} from './runtime';


const THICKNESS = 0.12;
const PLATE_IN = 0.15;
const MAX_DELAY = 0.55;
const BUTTON_PRESS_AT = 600;
const BUTTON_PRESS = 360;

const RECTS: [number, number, number, number][] = [
  [0, 1.3, 4.0, 0.28],
  [-0.775, 0.55, 2.45, 1.0],
  [1.275, 0.55, 1.45, 1.0],
  [-1.3, -0.2, 1.4, 0.12],
  [-1.4, -0.4, 1.2, 0.12],
  [-1.35, -0.6, 1.3, 0.12],
  [0.65, -0.4, 0.9, 0.32],
  [-1.35, -1.15, 1.3, 0.7],
  [0, -1.15, 1.3, 0.7],
  [1.35, -1.15, 1.3, 0.7],
];

const COLORS = {
  pieces: [CHARCOAL, GRAY_LIGHT, WHITE, CHARCOAL, GRAY, GRAY, ORANGE, WHITE, TEAL, YELLOW],
  plate: WHITE,
  guide: CHARCOAL,
};

const BUTTON_INDEX = 6;

const GUIDES_X = [-2.0, -0.7, -0.65, 0.65, 0.7, 2.0];
const GUIDE_TOP = 1.44;
const GUIDE_BOTTOM = -1.5;

export function mountHeroMotif(root: HTMLElement, canvas: HTMLCanvasElement) {
  runMotif(root, canvas, {
    fitRadius: 2.9,
    timing: { holdScatter: 1800, gather: 2000, holdAlign: 3200, release: 1800 },
    messyRotation: [-0.42, 0.62, 0.06],
    alignedRotation: [-0.18, 0.28, 0],
    build(group, rand) {
      const colors = COLORS;
      const pieces: Piece[] = RECTS.map(([cx, cy, w, h], i) => {
        const mesh = new THREE.Mesh(createRoundedBox(w, h, THICKNESS, 0.04), matte(colors.pieces[i]));
        group.add(mesh);
        const aligned = new THREE.Vector3(cx, cy, 0);
        const scattered = aligned
          .clone()
          .multiplyScalar(1.25)
          .add(new THREE.Vector3((rand() - 0.5) * 1.6, (rand() - 0.5) * 1.2, (rand() - 0.5) * 2.4));
        return {
          obj: mesh,
          aligned,
          scattered,
          scatterRot: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.9),
          messyScale: 0.75 + rand() * 0.45,
          delay: PLATE_IN + (i / (RECTS.length - 1)) * (MAX_DELAY - PLATE_IN),
          phase: rand() * Math.PI * 2,
        };
      });

      const plate = new THREE.Mesh(createRoundedBox(4.3, 3.3, 0.06, 0.04), matte(colors.plate));
      plate.position.z = -0.12;
      group.add(plate);

      const guidePoints = GUIDES_X.flatMap((x) => [
        new THREE.Vector3(x, GUIDE_TOP, -0.085),
        new THREE.Vector3(x, GUIDE_BOTTOM, -0.085),
      ]);
      const guideMaterial = new THREE.LineBasicMaterial({ color: colors.guide, transparent: true, opacity: 0 });
      const guides = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(guidePoints), guideMaterial);
      group.add(guides);

      const button = pieces[BUTTON_INDEX].obj;

      return {
        update(state) {
          updatePieces(pieces, state, MAX_DELAY);

          const plateIn = clamp01(state.gather / PLATE_IN);
          const p = Math.max(0.001, state.releasing ? plateIn : easeOutBack(plateIn));
          plate.scale.set(p, p, 1);
          plate.visible = p > 0.01;

          guideMaterial.opacity = 0.35 * plateIn * clamp01((1 - state.gather) / 0.2);
          guides.visible = guideMaterial.opacity > 0.01;

          const { holdScatter, gather } = state.timing;
          const t = (state.cycleTime - holdScatter - gather - BUTTON_PRESS_AT) / BUTTON_PRESS;
          if (state.gather >= 1 && t > 0 && t < 1) {
            button.position.z -= 0.07 * Math.sin(Math.PI * t);
          }
        },
      };
    },
  });
}
