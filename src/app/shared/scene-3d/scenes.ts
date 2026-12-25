import * as THREE from 'three';

/** A themed 3D object plus its per-frame animation. */
interface ThemeScene {
  group: THREE.Group;
  update(t: number): void;
  /** Optional screen-aware placement; gets the visible half-width/height at z = 0 and skips auto-scaling. */
  layout?(halfW: number, halfH: number): void;
}

/** Right half of the bat outline as [control, end] quadratic segments; the left half is mirrored. */
const BAT_START: [number, number] = [0, 0.32];
const BAT_RIGHT: [[number, number] | null, [number, number]][] = [
  [null, [0.1, 0.32]],
  [null, [0.17, 0.62]],
  [null, [0.25, 0.25]],
  [[0.55, 0.6], [1.0, 0.55]],
  [[1.45, 0.45], [1.7, -0.05]],
  [[1.35, 0.05], [1.15, -0.2]],
  [[0.85, -0.1], [0.65, -0.35]],
  [[0.3, -0.3], [0, -0.75]],
];

function batShape() {
  const shape = new THREE.Shape();
  shape.moveTo(...BAT_START);
  const pts = [BAT_START, ...BAT_RIGHT.map(([, e]) => e)];
  BAT_RIGHT.forEach(([c, e]) => (c ? shape.quadraticCurveTo(c[0], c[1], e[0], e[1]) : shape.lineTo(e[0], e[1])));
  for (let i = BAT_RIGHT.length - 1; i >= 0; i--) {
    const c = BAT_RIGHT[i][0];
    const e = pts[i];
    if (c) shape.quadraticCurveTo(-c[0], c[1], -e[0], e[1]);
    else shape.lineTo(-e[0], e[1]);
  }
  return shape;
}

const CAMERA_Z = 9;

const cssColor = (name: string, fallback: string) =>
  getComputedStyle(document.body).getPropertyValue(name).trim() || fallback;

function glowMat(color: THREE.ColorRepresentation, opacity = 1) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

function lineMat(color: THREE.ColorRepresentation, opacity = 1) {
  return new THREE.LineBasicMaterial({ color, transparent: true, opacity });
}

function edges(geo: THREE.BufferGeometry, mat: THREE.LineBasicMaterial) {
  return new THREE.LineSegments(new THREE.EdgesGeometry(geo), mat);
}

function ironman(): ThemeScene {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: '#9fb4c2', metalness: 0.9, roughness: 0.3 });
  const cyan = '#7fe6ff';

  g.add(new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.14, 24, 96), metal));

  const coils = new THREE.Group();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 0.32), metal);
    seg.position.set(Math.sin(a) * 1.75, Math.cos(a) * 1.75, 0);
    seg.rotation.z = -a;
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.46, 0.34), glowMat(cyan, 0.85));
    light.position.set(seg.position.x, seg.position.y, 0.02);
    light.rotation.z = -a;
    coils.add(seg, light);
  }
  g.add(coils);

  g.add(new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.09, 16, 72), metal));

  const dashes = new THREE.Group();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.05), glowMat(cyan, 0.9));
    d.position.set(Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0.1);
    d.rotation.z = a + Math.PI / 2;
    dashes.add(d);
  }
  g.add(dashes);

  const core = new THREE.Mesh(new THREE.SphereGeometry(0.45, 32, 16), glowMat('#e6fbff'));
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.75, 32, 16), glowMat(cyan, 0.35));
  const glow = new THREE.PointLight(cyan, 30, 12);
  glow.position.z = 1;
  g.add(core, halo, glow);

  return {
    group: g,
    update(t) {
      coils.rotation.z = t * 0.25;
      dashes.rotation.z = -t * 0.9;
      halo.scale.setScalar(1 + Math.sin(t * 2.4) * 0.12);
      glow.intensity = 24 + Math.sin(t * 2.4) * 8;
    },
  };
}

function batman(): ThemeScene {
  const g = new THREE.Group();
  const yellow = '#ffd60a';
  const batGeo = new THREE.ExtrudeGeometry(batShape(), {
    depth: 0.25,
    curveSegments: 16,
    bevelEnabled: true,
    bevelSize: 0.03,
    bevelThickness: 0.05,
    bevelSegments: 2,
  });
  batGeo.center();
  batGeo.scale(1.25, 1.25, 1.25);

  // Bat signal projected in the sky: glowing disc with the emblem in front of it.
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 64), glowMat(yellow, 0.55));
  disc.scale.set(2.7, 1.7, 1);
  disc.position.z = -0.4;
  const corona = new THREE.Mesh(new THREE.CircleGeometry(1, 64), glowMat(yellow, 0.12));
  corona.scale.set(3.4, 2.2, 1);
  corona.position.z = -0.5;
  const signal = new THREE.Group();
  signal.add(
    corona,
    disc,
    new THREE.Mesh(batGeo, new THREE.MeshStandardMaterial({ color: '#15171c', metalness: 0.7, roughness: 0.35 })),
    new THREE.LineSegments(new THREE.EdgesGeometry(batGeo, 30), lineMat(yellow, 0.6)),
  );

  // Beam: open frustum from the lens (y = 0, radius r0) to the signal (y = 1, radius 1).
  const cone = (r0: number) => {
    const geo = new THREE.CylinderGeometry(1, r0, 1, 48, 1, true);
    geo.translate(0, 0.5, 0);
    // Fade along the beam (additive blending, so darker = more transparent).
    const pos = geo.getAttribute('position');
    const col = new Float32Array(pos.count * 3).map((_, i) => 1 - 0.8 * pos.getY(Math.floor(i / 3)));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return geo;
  };
  const beamMat = (o: number) => Object.assign(glowMat(yellow, o), { side: THREE.DoubleSide, vertexColors: true });
  const outerBeam = new THREE.Mesh(cone(0.5), beamMat(0.08));
  const innerBeam = new THREE.Mesh(cone(0.5), beamMat(0.1));

  // Searchlight on the ground: metal drum with a glowing lens and bat stencil; local +z is the lens normal.
  const steel = new THREE.MeshStandardMaterial({ color: '#6b7280', metalness: 0.7, roughness: 0.3 });
  const drumGeo = new THREE.CylinderGeometry(1, 0.92, 0.7, 48);
  drumGeo.rotateX(Math.PI / 2);
  drumGeo.translate(0, 0, -0.4);
  const lensGeo = new THREE.CircleGeometry(0.86, 48);
  const stencilGeo = new THREE.ShapeGeometry(batShape(), 12);
  stencilGeo.center();
  stencilGeo.scale(0.38, 0.38, 1);
  const stencil = new THREE.Mesh(stencilGeo, new THREE.MeshBasicMaterial({ color: '#0b0c10' }));
  stencil.position.z = 0.03;
  const lampGlow = new THREE.Mesh(new THREE.CircleGeometry(1.25, 48), glowMat(yellow, 0.22));
  lampGlow.position.z = -0.01;
  const lamp = new THREE.Group();
  lamp.add(
    new THREE.Mesh(drumGeo, steel),
    new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.08, 16, 64), steel),
    new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.03, 12, 64), steel),
    lampGlow,
    new THREE.Mesh(lensGeo, glowMat('#fff8dc', 0.95)),
    stencil,
  );
  const lampLight = new THREE.PointLight('#fff3b0', 6, 4);
  lampLight.position.z = 0.8;
  lamp.add(lampLight);

  const light = new THREE.PointLight(yellow, 25, 10);
  g.add(outerBeam, innerBeam, lamp, signal, light);

  const up = new THREE.Vector3(0, 1, 0);
  return {
    group: g,
    layout(halfW, halfH) {
      const narrow = halfW < halfH;
      const k = Math.min(halfW * (narrow ? 0.58 : 0.42), halfH * 0.6) / 2.7;
      signal.scale.setScalar(Math.min(k, 1.2));
      // On portrait screens, push the signal up to just below the navbar (2.2 = corona half-height).
      const sy = narrow ? halfH * 0.85 - 2.2 * signal.scale.y : halfH * 0.42;
      signal.position.set(halfW * (narrow ? 0.3 : 0.48), sy, -1);
      // Lamp sits in the bottom-left corner, aimed at the signal and tilted toward the viewer so the lens reads as an ellipse.
      const ls = Math.min(halfW, halfH) * (narrow ? 0.3 : 0.24);
      lamp.scale.setScalar(ls);
      lamp.position.set(-halfW + ls * 0.75, -halfH + ls * 0.75, -1);
      // Tilt is measured from the camera's line of sight, so the lens keeps the same oblique look in the corner.
      const toCam = new THREE.Vector3(0, 0, CAMERA_Z).sub(lamp.position).normalize();
      const aim = signal.position.clone().sub(lamp.position).projectOnPlane(toCam).normalize();
      const axis = toCam.multiplyScalar(Math.cos(0.95)).addScaledVector(aim, Math.sin(0.95));
      lamp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
      // Keep the stencil upright on screen: roll the lamp so its local +y projects to screen up.
      const yNow = new THREE.Vector3(0, 1, 0).applyQuaternion(lamp.quaternion);
      const yWant = new THREE.Vector3(0, 1, 0).projectOnPlane(axis).normalize();
      const roll = Math.atan2(yNow.clone().cross(yWant).dot(axis), yNow.dot(yWant));
      lamp.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, roll));
      light.position.set(signal.position.x, signal.position.y, 2.5);

      const src = lamp.position.clone().addScaledVector(axis, ls * 0.05);
      const dir = signal.position.clone().sub(src);
      const len = dir.length();
      const q = new THREE.Quaternion().setFromUnitVectors(up, dir.normalize());
      const r = 1.7 * signal.scale.x;
      for (const [beam, w] of [[outerBeam, 1], [innerBeam, 0.55]] as const) {
        const r0 = (ls * 0.86 * (w === 1 ? 1 : 0.7)) / (r * w);
        beam.geometry.dispose();
        beam.geometry = cone(Math.min(r0, 1));
        beam.position.copy(src);
        beam.quaternion.copy(q);
        beam.scale.set(r * w, len, r * w);
      }
    },
    update(t) {
      const flicker = Math.sin(t * 3.1) * 0.04 + Math.sin(t * 7.3) * 0.02;
      (disc.material as THREE.MeshBasicMaterial).opacity = 0.5 + flicker;
      (innerBeam.material as THREE.MeshBasicMaterial).opacity = 0.1 + flicker * 0.3;
      lampGlow.scale.setScalar(1 + Math.sin(t * 2.2) * 0.06);
    },
  };
}

function doom(): ThemeScene {
  const g = new THREE.Group();
  const green = '#39ff88';
  const iron = new THREE.MeshStandardMaterial({ color: '#a7b0b6', metalness: 0.9, roughness: 0.38 });

  // Forged face plate with eye slits and a mouth grille cut through it.
  const plate = new THREE.Shape();
  plate.moveTo(-1.0, 1.3);
  plate.quadraticCurveTo(0, 1.75, 1.0, 1.3);
  plate.lineTo(1.08, 0.1);
  plate.quadraticCurveTo(1.0, -0.85, 0.5, -1.6);
  plate.lineTo(-0.5, -1.6);
  plate.quadraticCurveTo(-1.0, -0.85, -1.08, 0.1);
  plate.closePath();
  const eye = (s: number) => {
    const p = new THREE.Path();
    p.moveTo(s * 0.12, 0.28);
    p.lineTo(s * 0.72, 0.42);
    p.lineTo(s * 0.68, 0.56);
    p.lineTo(s * 0.12, 0.44);
    p.closePath();
    return p;
  };
  plate.holes.push(eye(1), eye(-1));
  for (let i = -2; i <= 2; i++) {
    const slot = new THREE.Path();
    const x = i * 0.2;
    slot.moveTo(x - 0.05, -0.75);
    slot.lineTo(x + 0.05, -0.75);
    slot.lineTo(x + 0.05, -1.2);
    slot.lineTo(x - 0.05, -1.2);
    slot.closePath();
    plate.holes.push(slot);
  }
  const maskGeo = new THREE.ExtrudeGeometry(plate, {
    depth: 0.3,
    curveSegments: 20,
    bevelEnabled: true,
    bevelSize: 0.05,
    bevelThickness: 0.08,
    bevelSegments: 3,
  });
  maskGeo.translate(0, 0, -0.15);
  const mask = new THREE.Group();
  mask.add(new THREE.Mesh(maskGeo, iron), new THREE.LineSegments(new THREE.EdgesGeometry(maskGeo, 35), lineMat('#2a3035', 0.6)));

  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.85, 0.12), iron);
  ridge.position.set(0, -0.15, 0.2);
  mask.add(ridge);

  // Green fire behind the slits shows through the cut-outs.
  const eyeGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.6), glowMat(green, 0.95));
  eyeGlow.position.set(0, 0.42, -0.25);
  const mouthGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), glowMat('#0d5a2c', 0.8));
  mouthGlow.position.set(0, -0.97, -0.25);
  mask.add(eyeGlow, mouthGlow);

  // Hood framing the mask.
  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(0, 2.35);
  hoodShape.bezierCurveTo(1.6, 2.35, 1.95, 0.6, 1.75, -2.2);
  hoodShape.lineTo(-1.75, -2.2);
  hoodShape.bezierCurveTo(-1.95, 0.6, -1.6, 2.35, 0, 2.35);
  const hood = new THREE.Mesh(
    new THREE.ShapeGeometry(hoodShape, 24),
    new THREE.MeshStandardMaterial({ color: '#0f4a28', metalness: 0.1, roughness: 0.85 }),
  );
  hood.position.z = -0.45;
  mask.add(hood);

  // Arcane sigil: double ring, hexagram and rune ticks.
  const sigil = new THREE.Group();
  sigil.add(
    new THREE.Mesh(new THREE.TorusGeometry(2.75, 0.025, 8, 160), glowMat(green, 0.8)),
    new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.018, 8, 160), glowMat(green, 0.55)),
  );
  for (const rot of [0, Math.PI]) {
    const tri = Array.from({ length: 4 }, (_, i) => {
      const a = rot + Math.PI / 2 + (i / 3) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * 2.45, Math.sin(a) * 2.45, 0);
    });
    sigil.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(tri), lineMat(green, 0.45)));
  }
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.04, i % 3 ? 0.12 : 0.22, 0.02), glowMat(green, 0.75));
    tick.position.set(Math.cos(a) * 2.6, Math.sin(a) * 2.6, 0);
    tick.rotation.z = a + Math.PI / 2;
    sigil.add(tick);
  }
  sigil.position.z = -0.9;

  // Embers drifting upward.
  const EMBERS = 140;
  const emberPos = new Float32Array(EMBERS * 3).map((_, i) =>
    i % 3 === 0 ? (Math.random() - 0.5) * 7 : i % 3 === 1 ? (Math.random() - 0.5) * 7 : (Math.random() - 0.5) * 2,
  );
  const emberGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const embers = new THREE.Points(
    emberGeo,
    new THREE.PointsMaterial({ color: green, size: 0.06, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }),
  );

  const light = new THREE.PointLight(green, 18, 10);
  light.position.set(0, 0.4, 1.5);
  g.add(sigil, embers, mask, light);

  let last = 0;
  return {
    group: g,
    update(t) {
      const dt = Math.min(t - last, 0.1);
      last = t;
      mask.rotation.y = Math.sin(t * 0.35) * 0.3;
      mask.rotation.x = Math.sin(t * 0.25) * 0.06;
      sigil.rotation.z = t * 0.12;
      const pulse = 0.8 + Math.sin(t * 2.2) * 0.15 + Math.sin(t * 5.3) * 0.05;
      (eyeGlow.material as THREE.MeshBasicMaterial).opacity = pulse;
      light.intensity = 14 + pulse * 6;
      for (let i = 1; i < emberPos.length; i += 3) {
        emberPos[i] += dt * 0.5;
        if (emberPos[i] > 3.5) emberPos[i] = -3.5;
      }
      emberGeo.getAttribute('position').needsUpdate = true;
    },
  };
}

function developer(): ThemeScene {
  const g = new THREE.Group();
  const a = cssColor('--brand-blue', '#58a6ff');
  const b = cssColor('--accent', '#bc8cff');
  const bar = (len: number, color: string, x: number, y: number, rz: number) => {
    const geo = new THREE.BoxGeometry(0.24, len, 0.24);
    const m = new THREE.Group();
    m.add(edges(geo, lineMat(color)), new THREE.Mesh(geo, glowMat(color, 0.12)));
    m.position.set(x, y, 0);
    m.rotation.z = rz;
    return m;
  };
  const left = new THREE.Group();
  left.add(bar(1.5, a, -1.9, 0.5, -0.8), bar(1.5, a, -1.9, -0.5, 0.8));
  const right = new THREE.Group();
  right.add(bar(1.5, a, 1.9, 0.5, 0.8), bar(1.5, a, 1.9, -0.5, -0.8));
  const slash = bar(3, b, 0, 0, -0.35);
  g.add(left, right, slash);

  const dots = new THREE.Points(
    new THREE.BufferGeometry().setAttribute(
      'position',
      new THREE.Float32BufferAttribute(Array.from({ length: 360 }, () => (Math.random() - 0.5) * 9), 3),
    ),
    new THREE.PointsMaterial({ color: a, size: 0.04, transparent: true, opacity: 0.7 }),
  );
  g.add(dots);

  return {
    group: g,
    update(t) {
      g.rotation.y = Math.sin(t * 0.4) * 0.7;
      g.rotation.x = Math.sin(t * 0.3) * 0.15;
      left.position.x = -Math.abs(Math.sin(t * 0.8)) * 0.25;
      right.position.x = Math.abs(Math.sin(t * 0.8)) * 0.25;
      slash.rotation.y = t * 0.8;
      dots.rotation.y = -t * 0.05;
    },
  };
}

function enterprise(): ThemeScene {
  const g = new THREE.Group();
  const a = cssColor('--brand-blue', '#2b6cb0');
  const b = cssColor('--accent', '#0d9488');
  const globe = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.SphereGeometry(2, 20, 14)),
    lineMat(a, 0.45),
  );
  g.add(globe);

  const nodes: THREE.Mesh[] = [];
  [0.4, -0.7, 1.2].forEach((tilt, i) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6 + i * 0.25, 0.012, 8, 128), glowMat(b, 0.7));
    ring.rotation.set(Math.PI / 2 + tilt, tilt, 0);
    const node = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 8), glowMat(b));
    ring.add(node);
    nodes.push(node);
    g.add(ring);
  });

  return {
    group: g,
    update(t) {
      globe.rotation.y = t * 0.15;
      nodes.forEach((n, i) => {
        const r = 2.6 + i * 0.25;
        const ang = t * (0.6 + i * 0.25) + i * 2;
        n.position.set(Math.cos(ang) * r, Math.sin(ang) * r, 0);
      });
      g.rotation.x = Math.sin(t * 0.2) * 0.15;
    },
  };
}

function minimalist(): ThemeScene {
  const g = new THREE.Group();
  const cube = edges(new THREE.BoxGeometry(2.6, 2.6, 2.6), lineMat('#000000', 0.55));
  const ico = edges(new THREE.IcosahedronGeometry(1.1, 0), lineMat('#e10600', 0.8));
  g.add(cube, ico);
  return {
    group: g,
    update(t) {
      cube.rotation.set(t * 0.15, t * 0.2, 0);
      ico.rotation.set(-t * 0.3, -t * 0.25, t * 0.1);
    },
  };
}

function rings(): ThemeScene {
  const g = new THREE.Group();
  const a = cssColor('--brand-blue', '#2563eb');
  const b = cssColor('--accent', '#7c3aed');
  const mat = (c: string) =>
    new THREE.MeshStandardMaterial({ color: c, metalness: 0.4, roughness: 0.25, transparent: true, opacity: 0.85 });
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.09, 24, 128), mat(a));
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.09, 24, 128), mat(b));
  const r3 = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.09, 24, 128), mat(a));
  const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.45, 0.12, 128, 16), mat(b));
  g.add(r1, r2, r3, knot);
  return {
    group: g,
    update(t) {
      r1.rotation.set(t * 0.3, t * 0.2, 0);
      r2.rotation.set(-t * 0.25, t * 0.35, 0);
      r3.rotation.set(t * 0.4, -t * 0.3, 0);
      knot.rotation.set(t * 0.5, t * 0.4, 0);
      g.position.y = Math.sin(t * 0.7) * 0.1;
    },
  };
}

const BUILDERS: Record<string, () => ThemeScene> = {
  ironman,
  batman,
  doom,
  developer,
  enterprise,
  minimalist,
  light: rings,
  dark: rings,
};

/** Canvas opacity per theme, so the scene stays behind the content. */
const OPACITY: Record<string, number> = {
  ironman: 0.42,
  batman: 0.4,
  doom: 0.42,
  developer: 0.4,
  enterprise: 0.35,
  minimalist: 0.22,
  light: 0.28,
  dark: 0.35,
};

export interface BackdropHandle {
  setTheme(theme: string): void;
  destroy(): void;
}

export function createBackdrop(canvas: HTMLCanvasElement, reducedMotion: boolean): BackdropHandle {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.z = CAMERA_Z;
  scene.add(new THREE.AmbientLight('#ffffff', 0.6));
  const key = new THREE.DirectionalLight('#ffffff', 2);
  key.position.set(3, 4, 6);
  scene.add(key);

  let current: ThemeScene | null = null;
  let themeName = '';
  let raf = 0;
  const clock = new THREE.Clock();

  const layout = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (current?.layout) {
      const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
      current.layout(halfH * camera.aspect, halfH);
    } else if (current) {
      current.group.scale.setScalar(camera.aspect > 1.2 ? 1.25 : Math.max(0.55, camera.aspect * 0.95));
    }
    if (reducedMotion) frame();
  };

  const frame = () => {
    if (!current) return;
    current.update(clock.getElapsedTime());
    renderer.render(scene, camera);
  };

  const loop = () => {
    frame();
    raf = requestAnimationFrame(loop);
  };

  const start = () => {
    cancelAnimationFrame(raf);
    if (reducedMotion) frame();
    else if (!document.hidden) loop();
  };

  const disposeScene = () => {
    if (!current) return;
    scene.remove(current.group);
    current.group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      mats.forEach((x) => x.dispose());
    });
    current = null;
  };

  const onVisibility = () => (document.hidden ? cancelAnimationFrame(raf) : start());

  window.addEventListener('resize', layout);
  document.addEventListener('visibilitychange', onVisibility);

  return {
    setTheme(theme) {
      if (theme === themeName) return;
      themeName = theme;
      disposeScene();
      const build = BUILDERS[theme];
      if (!build) {
        cancelAnimationFrame(raf);
        renderer.clear();
        canvas.style.opacity = '0';
        return;
      }
      current = build();
      scene.add(current.group);
      canvas.style.opacity = String(OPACITY[theme] ?? 0.3);
      layout();
      start();
    },
    destroy() {
      cancelAnimationFrame(raf);
      disposeScene();
      window.removeEventListener('resize', layout);
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.dispose();
    },
  };
}
