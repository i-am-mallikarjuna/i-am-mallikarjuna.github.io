import { Component, ElementRef, OnDestroy, computed, effect, signal, untracked, viewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { applyMoves } from './cube4';
import { CubeView } from './cube-view';
import { Lab, PALETTE, classifyStickers, guessColor, sampleGrid } from './color-detect';
import { SideWatcher } from './auto-capture';
import { TurnTracker, greyFrame } from './motion';
import { Orientation, START, faceCamera, facingFace, suggestTurn, toFaceLayout, turn } from './orientation';
import { Speaker, VoiceCommand, VoiceCommands, describeMove } from './speech';
import type { SolveResult } from './solver4';

type Phase = 'intro' | 'scan' | 'review' | 'solving' | 'guide' | 'done';
type Facing = 'environment' | 'user';

interface Step {
  token: string;
  phrase: string;
  stage: number;
  stageTitle: string;
  // 1-based position of the move inside its stage.
  number: number;
  stageLength: number;
}

const FACE_LABELS = ['Top', 'Right', 'Front', 'Bottom', 'Left', 'Back'];

const FIRST_SIDE = 'Hold any side up to the camera, upright, and fit the stickers in the grid. This side becomes the front.';
const LOST_TRACK = "I couldn't tell which way you turned the cube. Tap the side you are showing.";
const CAMERA_KEY = 'cube-solver-camera';

// Where each face sits in the unfolded net: [row, column].
const NET_POSITIONS: [number, number][] = [
  [1, 2],
  [2, 3],
  [2, 2],
  [3, 2],
  [2, 1],
  [2, 4],
];

// White top, green front, red right: the usual sticker scheme, used as the starting point for typing colours in.
const DEFAULT_SCHEME = [0, 2, 5, 1, 3, 4];

const SAMPLE_SIZE = 160;

// Auto play: how long each turn takes and how long to wait after the spoken step before the next move.
export const PACES = {
  slow: { label: 'Slow', turnMs: 1600, pauseMs: 4000 },
  normal: { label: 'Normal', turnMs: 1100, pauseMs: 2500 },
  fast: { label: 'Fast', turnMs: 700, pauseMs: 1200 },
} as const;
export type Pace = keyof typeof PACES;
const MANUAL_TURN_MS = 450;

function readCamera(): Facing {
  try {
    return localStorage.getItem(CAMERA_KEY) === 'user' ? 'user' : 'environment';
  } catch {
    return 'environment';
  }
}

@Component({
  selector: 'app-cube-solver',
  standalone: true,
  imports: [MatIconModule],
  templateUrl: './cube-solver.html',
  styleUrl: './cube-solver.scss',
  host: { '(document:keydown)': 'onKey($event)' },
})
export class CubeSolver implements OnDestroy {
  readonly palette = PALETTE;
  readonly faceLabels = FACE_LABELS;
  readonly netPositions = NET_POSITIONS;
  readonly cells = Array.from({ length: 16 }, (_, i) => i);

  readonly phase = signal<Phase>('intro');
  readonly error = signal('');

  // ---- Scanning ----
  // Faces captured so far, in the order they were captured.
  readonly captured = signal<number[]>([]);
  // How the cube is held, followed from the way it is turned between sides.
  readonly orientation = signal<Orientation>(START);
  readonly facing = computed(() => facingFace(this.orientation()));
  // A new side is held up but no turn was seen, so the user is asked which side it is.
  readonly lostTrack = signal(false);
  readonly scanText = computed(() => this.describeScan());
  readonly live = signal<number[]>([]);
  readonly mirrored = signal(false);
  readonly guideWidth = signal(60);
  readonly cameraFacing = signal<Facing>(readCamera());
  readonly canFlip = signal(false);
  // Captures a side by itself once it is held steady in the grid.
  readonly autoCapture = signal(true);
  readonly holdProgress = signal(0);
  readonly justCaptured = signal(false);
  private watcher = new SideWatcher();
  private tracker = new TurnTracker();
  private ticks = 0;
  private cameraRequest = 0;
  private scans: Lab[][] = [];
  private stream?: MediaStream;
  private sampler?: ReturnType<typeof setInterval>;
  private canvas?: HTMLCanvasElement;
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');

  // ---- Reviewing colours ----
  readonly facelets = signal<number[]>([]);
  readonly brush = signal(0);
  readonly counts = computed(() => PALETTE.map((_, color) => this.facelets().filter((c) => c === color).length));
  readonly countsOk = computed(() => this.counts().every((n) => n === 16));

  // ---- Guiding ----
  readonly steps = signal<Step[]>([]);
  readonly stepIndex = signal(0);
  readonly step = computed(() => this.steps()[this.stepIndex()]);
  readonly stages = signal<string[]>([]);
  readonly progress = computed(() => (this.steps().length ? (this.stepIndex() / this.steps().length) * 100 : 0));
  private states: Uint8Array[] = [];
  private view?: CubeView;
  private readonly cubeHost = viewChild<ElementRef<HTMLElement>>('cubeHost');

  // ---- Auto play ----
  readonly paces = Object.entries(PACES).map(([id, p]) => ({ id: id as Pace, label: p.label }));
  readonly autoPlay = signal(false);
  readonly pace = signal<Pace>('normal');
  private autoTimer?: ReturnType<typeof setTimeout>;

  // ---- Sound and voice ----
  private speaker = new Speaker();
  readonly soundOn = signal(true);
  readonly voiceOn = signal(false);
  private voice = new VoiceCommands(
    (command) => this.onVoice(command),
    () => this.speaker.speaking,
    (reason) => {
      this.voiceOn.set(false);
      this.error.set(reason);
    },
  );
  readonly voiceSupported = this.voice.supported;
  readonly speechSupported = this.speaker.supported;

  private worker?: Worker;

  constructor() {
    this.startWorker();

    effect(() => {
      const video = this.video()?.nativeElement;
      if (video && this.phase() === 'scan' && !this.stream) this.startCamera(video);
    });

    effect(() => {
      const host = this.cubeHost()?.nativeElement;
      if (host && !this.view) {
        this.view = new CubeView(host);
        // Give the user a moment to look at the cube before the first move plays.
        this.view.setState(this.states[untracked(this.stepIndex)] ?? []);
        setTimeout(() => this.animateStep(), 1200);
      } else if (!host && this.view) {
        this.view.dispose();
        this.view = undefined;
      }
    });
  }

  // ---- Phase changes ----

  startScan() {
    this.error.set('');
    this.resetScan();
    this.phase.set('scan');
    this.say(FIRST_SIDE);
  }

  private resetScan() {
    this.scans = [];
    this.captured.set([]);
    this.orientation.set(START);
    this.lostTrack.set(false);
    this.watcher.clear();
    this.tracker.reset();
  }

  enterByHand() {
    this.stopCamera();
    this.error.set('');
    this.facelets.set(DEFAULT_SCHEME.flatMap((color) => Array(16).fill(color)));
    this.phase.set('review');
  }

  restart() {
    this.stopCamera();
    this.stopAuto();
    this.speaker.stop();
    this.error.set('');
    this.phase.set('intro');
  }

  // ---- Camera ----

  private async startCamera(video: HTMLVideoElement) {
    if (!navigator.mediaDevices?.getUserMedia) {
      this.error.set('This browser cannot use the camera. You can type the colours in instead.');
      return;
    }
    const request = ++this.cameraRequest;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: this.cameraFacing() }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
    } catch {
      if (request === this.cameraRequest) this.error.set('Camera access was blocked. Allow the camera, or type the colours in instead.');
      return;
    }
    // A newer request (a camera flip) or leaving the scan makes this stream unwanted.
    if (request !== this.cameraRequest || this.phase() !== 'scan') {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    this.stream = stream;
    // Front cameras feel natural mirrored, like a mirror; the samples stay in the camera's true view.
    this.mirrored.set(stream.getVideoTracks()[0]?.getSettings().facingMode !== 'environment');
    video.srcObject = stream;
    await video.play().catch(() => {});
    this.sampler = setInterval(() => this.sampleLive(), 100);
    navigator.mediaDevices
      .enumerateDevices?.()
      .then((devices) => this.canFlip.set(devices.filter((d) => d.kind === 'videoinput').length > 1))
      .catch(() => {});
  }

  private stopCamera() {
    this.cameraRequest++;
    clearInterval(this.sampler);
    this.sampler = undefined;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
    this.live.set([]);
    this.holdProgress.set(0);
  }

  // Switches between the front and back cameras. Turns can't be followed across cameras, so any sides captured are dropped.
  flipCamera() {
    const video = this.video()?.nativeElement;
    if (!video) return;
    this.stopCamera();
    this.cameraFacing.update((f) => (f === 'user' ? 'environment' : 'user'));
    try {
      localStorage.setItem(CAMERA_KEY, this.cameraFacing());
    } catch {}
    const hadSides = this.captured().length > 0;
    this.resetScan();
    if (hadSides) this.say('Switched camera, so the scan starts again. ' + FIRST_SIDE);
    this.startCamera(video);
  }

  private grab(): ImageData | undefined {
    const video = this.video()?.nativeElement;
    if (!video || !video.videoWidth) return undefined;
    const side = Math.min(video.videoWidth, video.videoHeight) * 0.6;
    this.guideWidth.set((side / video.videoWidth) * 100);
    this.canvas ??= Object.assign(document.createElement('canvas'), { width: SAMPLE_SIZE, height: SAMPLE_SIZE });
    const ctx = this.canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    return ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
  }

  // Runs ten times a second: follows the cube's turns every time, and reads the colours every other time.
  private sampleLive() {
    const image = this.grab();
    if (!image || this.phase() !== 'scan') return;
    const turns = this.tracker.feed(greyFrame(image));
    // Turns before the first capture don't matter: whichever side is captured first becomes the front.
    if (turns.length && this.captured().length) {
      this.orientation.update((o) => turns.reduce(turn, o));
      this.lostTrack.set(false);
    }
    if (this.ticks++ % 2) return;
    const labs = sampleGrid(image);
    this.live.set(labs.map(guessColor));
    const progress = this.autoCapture() ? this.watcher.feed(labs) : 0;
    const known = this.captured().includes(this.facing());
    this.holdProgress.set(known ? 0 : progress);
    if (progress < 1) return;
    if (!known) {
      this.capture(labs);
    } else if (!this.lostTrack()) {
      this.lostTrack.set(true);
      this.say(LOST_TRACK);
    }
  }

  toggleAutoCapture() {
    this.autoCapture.update((on) => !on);
    this.watcher.reset();
    this.holdProgress.set(0);
  }

  // Live dots in the order they appear on screen.
  liveAt(cell: number) {
    const col = cell % 4;
    const index = this.mirrored() ? cell - col + (3 - col) : cell;
    const color = this.live()[index];
    return color === undefined ? 'transparent' : PALETTE[color].hex;
  }

  isCaptured(face: number) {
    return this.captured().includes(face);
  }

  // The user says which side is facing the camera, when a turn was missed or read wrongly.
  setFacing(face: number) {
    if (!this.captured().length) return;
    this.orientation.update((o) => faceCamera(o, face));
    this.lostTrack.set(false);
    this.tracker.reset();
    this.watcher.clear();
    this.say(this.scanText());
  }

  // Captures the side facing the camera. The first side captured is the front; a side captured again is replaced.
  capture(sampled?: Lab[]) {
    const image = sampled ? undefined : this.grab();
    const labs = sampled ?? (image && sampleGrid(image));
    if (!labs) return;
    const face = this.facing();
    this.scans[face] = toFaceLayout(labs, this.orientation());
    this.captured.update((faces) => [...faces.filter((f) => f !== face), face]);
    this.lostTrack.set(false);
    this.watcher.reset(labs);
    this.tracker.reset();
    this.holdProgress.set(0);
    this.justCaptured.set(true);
    setTimeout(() => this.justCaptured.set(false), 600);
    navigator.vibrate?.(80);
    if (this.captured().length < 6) {
      this.say(`Got the ${FACE_LABELS[face].toLowerCase()}. ${this.scanText()}`);
      return;
    }
    this.stopCamera();
    const byFace: Lab[] = [];
    for (let f = 0; f < 6; f++) byFace.push(...this.scans[f]);
    this.facelets.set(classifyStickers(byFace));
    this.phase.set('review');
    this.say('Got all six sides. Check the colours match your cube, tap any sticker to fix it, then press solve.');
  }

  // Forgets the last side captured so it can be captured again.
  retakePrevious() {
    const faces = this.captured();
    if (!faces.length) return;
    const last = faces[faces.length - 1];
    if (faces.length === 1) {
      this.resetScan();
      this.say(FIRST_SIDE);
      return;
    }
    this.captured.set(faces.slice(0, -1));
    this.lostTrack.set(false);
    this.watcher.clear();
    this.say(`Show the ${FACE_LABELS[last].toLowerCase()} side again. ${this.scanText()}`);
  }

  // What to tell the user next while scanning.
  private describeScan() {
    const captured = this.captured();
    if (!captured.length) return FIRST_SIDE;
    if (this.lostTrack()) return LOST_TRACK;
    const o = this.orientation();
    const facing = facingFace(o);
    const name = (f: number) => FACE_LABELS[f].toLowerCase();
    if (!captured.includes(facing)) return `Showing the ${name(facing)} side. Hold it still in the grid.`;
    const t = suggestTurn(o, captured);
    if (!t) return '';
    if (t === 'over') return `Turn the cube round to show the ${name([0, 1, 2, 3, 4, 5].find((f) => !captured.includes(f))!)} side.`;
    const target = name(facingFace(turn(o, t)));
    if (t === 'down' || t === 'up') return `Tip the top ${t === 'down' ? 'toward' : 'away from'} the camera to show the ${target} side.`;
    // The front camera's picture is mirrored, so left and right swap on screen.
    const side = (t === 'left') !== this.mirrored() ? 'left' : 'right';
    return `Turn the cube to the ${side} to show the ${target} side.`;
  }

  // ---- Review ----

  paint(face: number, cell: number) {
    this.facelets.update((f) => f.map((c, i) => (i === face * 16 + cell ? this.brush() : c)));
  }

  solve() {
    if (!this.countsOk()) {
      this.error.set('Each colour must appear exactly 16 times. Fix the colours marked in red first.');
      return;
    }
    this.error.set('');
    this.phase.set('solving');
    const facelets = this.facelets();
    if (this.worker) {
      this.worker.onmessage = ({ data }) => (data.error ? this.solveFailed(data.error) : this.solved(data.result, facelets));
      this.worker.postMessage(facelets);
    } else {
      this.solveHere(facelets);
    }
  }

  private startWorker() {
    if (typeof Worker === 'undefined') return;
    try {
      this.worker = new Worker(new URL('./cube-solver.worker', import.meta.url), { type: 'module' });
      this.worker.onerror = () => {
        this.worker?.terminate();
        this.worker = undefined;
        if (this.phase() === 'solving') this.solveHere(this.facelets());
      };
    } catch {
      this.worker = undefined;
    }
  }

  // Used when the browser blocks workers; the page pauses for a moment while it thinks.
  private async solveHere(facelets: number[]) {
    const { solve4x4, ScanError } = await import('./solver4');
    setTimeout(() => {
      try {
        this.solved(solve4x4(facelets), facelets);
      } catch (e) {
        this.solveFailed(e instanceof ScanError ? e.message : 'Something went wrong while solving. Please check the colours.');
      }
    }, 50);
  }

  private solveFailed(message: string) {
    this.error.set(message);
    this.phase.set('review');
    this.say('That does not look like a real cube. ' + message);
  }

  private solved(result: SolveResult, facelets: number[]) {
    const steps: Step[] = [];
    result.stages.forEach((stage, s) =>
      stage.moves.forEach((token, i) =>
        steps.push({ token, phrase: describeMove(token), stage: s, stageTitle: stage.title, number: i + 1, stageLength: stage.moves.length }),
      ),
    );
    let state: Uint8Array = Uint8Array.from(facelets);
    this.states = [state];
    for (const step of steps) {
      state = applyMoves(state, [step.token]);
      this.states.push(state);
    }
    this.stages.set(result.stages.map((s) => s.title));
    this.steps.set(steps);
    this.stepIndex.set(0);
    if (!steps.length) {
      this.phase.set('done');
      this.say('Your cube is already solved!');
      return;
    }
    this.phase.set('guide');
    this.say(`Solved it in ${steps.length} moves. Hold the cube like the picture: the front facing you and the top up.`, true);
    this.showStep(true);
  }

  // ---- Guide ----

  next() {
    if (this.phase() !== 'guide') return;
    if (this.stepIndex() === this.steps().length - 1) {
      this.stopAuto();
      this.phase.set('done');
      this.say('Done! Your cube is solved. Well done!');
      return;
    }
    this.stepIndex.update((i) => i + 1);
    this.showStep();
  }

  previous() {
    if (this.phase() !== 'guide' || this.stepIndex() === 0) return;
    this.stepIndex.update((i) => i - 1);
    this.showStep();
  }

  repeat() {
    if (this.phase() === 'guide') this.showStep();
  }

  private showStep(queue = false) {
    const step = this.step();
    if (!step || this.phase() !== 'guide') return;
    this.animateStep();
    const intro = step.number === 1 ? `Stage ${step.stage + 1}: ${step.stageTitle}. ` : '';
    this.say(intro + step.phrase, queue);
  }

  private animateStep() {
    const step = this.step();
    const i = this.stepIndex();
    if (!step || this.phase() !== 'guide' || !this.view) return;
    clearTimeout(this.autoTimer);
    const turnMs = this.autoPlay() ? PACES[this.pace()].turnMs : MANUAL_TURN_MS;
    this.view.play(this.states[i], step.token, this.states[i + 1], turnMs, () => this.scheduleNext(i));
  }

  // ---- Auto play ----

  toggleAuto() {
    if (this.autoPlay()) {
      this.stopAuto();
      this.say('Paused.');
      return;
    }
    this.autoPlay.set(true);
    this.showStep();
  }

  setPace(pace: Pace) {
    this.pace.set(pace);
  }

  private stopAuto() {
    this.autoPlay.set(false);
    clearTimeout(this.autoTimer);
  }

  // After a move has played, wait for the spoken step to finish and a short pause, then go on.
  private scheduleNext(index: number) {
    clearTimeout(this.autoTimer);
    if (!this.autoPlay()) return;
    const waitForSpeech = () => {
      if (!this.autoPlay() || this.stepIndex() !== index || this.phase() !== 'guide') return;
      if (this.speaker.speaking) {
        this.autoTimer = setTimeout(waitForSpeech, 200);
        return;
      }
      this.autoTimer = setTimeout(() => {
        if (this.autoPlay() && this.stepIndex() === index) this.next();
      }, PACES[this.pace()].pauseMs);
    };
    // Gives the speech a moment to start before checking whether it has finished.
    this.autoTimer = setTimeout(waitForSpeech, 300);
  }

  onKey(event: KeyboardEvent) {
    if (this.phase() !== 'guide' || (event.target as HTMLElement)?.closest?.('input, textarea')) return;
    const actions: Record<string, () => void> = {
      ArrowRight: () => this.next(),
      ' ': () => this.next(),
      ArrowLeft: () => this.previous(),
      r: () => this.repeat(),
      a: () => this.toggleAuto(),
    };
    const action = actions[event.key];
    if (action) {
      event.preventDefault();
      action();
    }
  }

  // ---- Sound and voice ----

  private say(text: string, queue = false) {
    if (this.soundOn()) this.speaker.say(text, queue);
  }

  toggleSound() {
    this.soundOn.update((on) => !on);
    this.speaker.enabled = this.soundOn();
    if (!this.soundOn()) this.speaker.stop();
  }

  toggleVoice() {
    this.error.set('');
    if (this.voiceOn()) {
      this.voice.stop();
      this.voiceOn.set(false);
    } else {
      this.voice.start();
      this.voiceOn.set(true);
      this.say('Voice control on. Say next, repeat, or previous.');
    }
  }

  private onVoice(command: VoiceCommand) {
    if (command === 'next') this.next();
    else if (command === 'previous') this.previous();
    else if (command === 'pause') this.autoPlay() && this.toggleAuto();
    else if (command === 'play') !this.autoPlay() && this.toggleAuto();
    else this.repeat();
  }

  ngOnDestroy() {
    clearTimeout(this.autoTimer);
    this.stopCamera();
    this.speaker.stop();
    this.voice.stop();
    this.worker?.terminate();
    this.view?.dispose();
  }
}
