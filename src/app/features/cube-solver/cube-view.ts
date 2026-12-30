import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { FACE_NORMALS, STICKERS, Vec, parseMove } from './cube4';
import { PALETTE } from './color-detect';

const TURN_MS = 450;

interface Piece {
  object: THREE.Object3D;
  // Position in the model's doubled coordinates, used to pick the layer that turns.
  pos: Vec;
}

// A 4x4 cube drawn with three.js that can play a single move as an animation.
export class CubeView {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  private controls: OrbitControls;
  private root = new THREE.Group();
  private pivot = new THREE.Group();
  private pieces: Piece[] = [];
  private stickers: THREE.MeshBasicMaterial[] = [];
  private turn?: {
    axis: THREE.Vector3;
    angle: number;
    start: number;
    duration: number;
    moving: Piece[];
    after: ArrayLike<number>;
    ending: boolean;
    onDone?: () => void;
  };
  private frame = 0;
  private resize: ResizeObserver;

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(this.renderer.domElement);

    this.camera.position.set(5.5, 5, 8);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enablePan = false;
    this.controls.enableZoom = false;
    this.scene.add(this.root, this.pivot);
    this.build();

    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(host);
    this.fit();
    this.loop();
  }

  private build() {
    const body = new THREE.MeshBasicMaterial({ color: 0x111111 });
    const box = new THREE.BoxGeometry(0.96, 0.96, 0.96);
    for (let x = -3; x <= 3; x += 2) {
      for (let y = -3; y <= 3; y += 2) {
        for (let z = -3; z <= 3; z += 2) {
          if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) !== 3) continue;
          const mesh = new THREE.Mesh(box, body);
          mesh.position.set(x / 2, y / 2, z / 2);
          this.root.add(mesh);
          this.pieces.push({ object: mesh, pos: [x, y, z] });
        }
      }
    }
    const plane = new THREE.PlaneGeometry(0.84, 0.84);
    for (const sticker of STICKERS) {
      const material = new THREE.MeshBasicMaterial({ color: 0x444444, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(plane, material);
      const normal = new THREE.Vector3(...sticker.normal);
      mesh.position.set(...sticker.pos).multiplyScalar(0.5).addScaledVector(normal, 0.485);
      mesh.lookAt(mesh.position.clone().add(normal));
      this.root.add(mesh);
      this.pieces.push({ object: mesh, pos: sticker.pos });
      this.stickers.push(material);
    }
  }

  setState(state: ArrayLike<number>) {
    this.finishTurn(false);
    this.stickers.forEach((material, i) => material.color.set(state[i] >= 0 ? PALETTE[state[i]].hex : '#555555'));
  }

  // Animates one move, then shows the cube as it is after the move. A half turn takes about 1.4 times as long.
  // onDone runs once the turn has settled, unless another move or state replaces it first.
  play(before: ArrayLike<number>, token: string, after: ArrayLike<number>, turnMs = TURN_MS, onDone?: () => void) {
    this.setState(before);
    const move = parseMove(token);
    const normal = FACE_NORMALS[move.face];
    const moving = this.pieces.filter((p) => move.depths.includes(p.pos[0] * normal[0] + p.pos[1] * normal[1] + p.pos[2] * normal[2]));
    moving.forEach((p) => this.pivot.attach(p.object));
    const angle = -(Math.PI / 2) * (move.amount === 3 ? -1 : move.amount);
    const duration = turnMs * Math.abs(angle / (Math.PI / 2)) ** 0.5;
    this.turn = { axis: new THREE.Vector3(...normal), angle, start: performance.now(), duration, moving, after, ending: false, onDone };
  }

  private finishTurn(showAfter: boolean) {
    if (!this.turn) return;
    const { moving, after, onDone } = this.turn;
    this.turn = undefined;
    this.pivot.quaternion.identity();
    this.pivot.updateMatrixWorld();
    moving.forEach((p) => this.root.attach(p.object));
    if (showAfter) {
      this.setState(after);
      onDone?.();
    }
  }

  private loop = () => {
    this.frame = requestAnimationFrame(this.loop);
    if (this.turn) {
      const t = Math.min(1, (performance.now() - this.turn.start) / this.turn.duration);
      // Starts and stops gently, so the eye can follow the layer.
      const eased = (1 - Math.cos(Math.PI * t)) / 2;
      this.pivot.quaternion.setFromAxisAngle(this.turn.axis, this.turn.angle * eased);
      if (t === 1 && !this.turn.ending) {
        const turn = this.turn;
        turn.ending = true;
        setTimeout(() => this.turn === turn && this.finishTurn(true), 300);
      }
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  private fit() {
    const width = this.host.clientWidth || 300;
    const height = this.host.clientHeight || 300;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(0, 0, 0);
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.resize.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
