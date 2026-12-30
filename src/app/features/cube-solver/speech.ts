import { parseMove } from './cube4';

// Each move as words, from the point of view of someone holding the cube with the front facing them.
const OUTER = ['Top layer', 'Right side', 'Front face', 'Bottom layer', 'Left side', 'Back face'];
const INNER = [
  'Inner slice under the top',
  'Inner slice next to the right side',
  'Inner slice behind the front',
  'Inner slice above the bottom',
  'Inner slice next to the left side',
  'Inner slice in front of the back',
];
const WIDE = ['Top two layers', 'Right two layers', 'Front two layers', 'Bottom two layers', 'Left two layers', 'Back two layers'];
// [clockwise, counter-clockwise] for each face, described as seen from the front.
const DIRECTIONS: [string, string][] = [
  ['to the left', 'to the right'],
  ['up', 'down'],
  ['clockwise', 'counter-clockwise'],
  ['to the right', 'to the left'],
  ['down', 'up'],
  ['counter-clockwise, as seen from the front', 'clockwise, as seen from the front'],
];

export function describeMove(token: string): string {
  const move = parseMove(token);
  const subject = (move.depths.length === 2 ? WIDE : move.depths[0] === 1 ? INNER : OUTER)[move.face];
  if (move.amount === 2) return `${subject}, turn twice`;
  return `${subject} ${DIRECTIONS[move.face][move.amount === 1 ? 0 : 1]}`;
}

export class Speaker {
  readonly supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  enabled = true;

  get speaking() {
    return this.supported && speechSynthesis.speaking;
  }

  say(text: string, queue = false) {
    if (!this.supported || !this.enabled) return;
    if (!queue) speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.95;
    speechSynthesis.speak(utterance);
  }

  stop() {
    if (this.supported) speechSynthesis.cancel();
  }
}

export type VoiceCommand = 'next' | 'repeat' | 'previous' | 'pause' | 'play';

const COMMANDS: [RegExp, VoiceCommand][] = [
  [/\b(pause|stop|wait|hold on)\b/, 'pause'],
  [/\b(play|resume|auto|continue)\b/, 'play'],
  [/\b(previous|go back|undo)\b/, 'previous'],
  [/\b(repeat|again|say that again)\b/, 'repeat'],
  [/\b(next|done|okay|ok|go)\b/, 'next'],
];

interface Recognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  start(): void;
  stop(): void;
}

type RecognitionConstructor = new () => Recognition;

const recognitionClass = (): RecognitionConstructor | undefined =>
  typeof window === 'undefined'
    ? undefined
    : ((window as unknown as Record<string, RecognitionConstructor | undefined>)['SpeechRecognition'] ??
      (window as unknown as Record<string, RecognitionConstructor | undefined>)['webkitSpeechRecognition']);

// Listens for "next", "repeat" and "previous". Words heard while the app is talking are ignored.
export class VoiceCommands {
  readonly supported = !!recognitionClass();
  private recognition?: Recognition;
  private active = false;

  constructor(
    private onCommand: (command: VoiceCommand) => void,
    private isSpeaking: () => boolean,
    private onStop: (reason: string) => void,
  ) {}

  start() {
    const Ctor = recognitionClass();
    if (!Ctor || this.active) return;
    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = 'en-US';
    recognition.onresult = (event) => {
      if (this.isSpeaking()) return;
      const heard = event.results[event.results.length - 1][0].transcript.toLowerCase();
      const match = COMMANDS.find(([pattern]) => pattern.test(heard));
      if (match) this.onCommand(match[1]);
    };
    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        this.stop();
        this.onStop('Microphone access was blocked.');
      }
    };
    // The browser stops listening after a pause, so keep restarting while switched on.
    recognition.onend = () => {
      if (this.active) {
        try {
          recognition.start();
        } catch {
          this.stop();
        }
      }
    };
    this.recognition = recognition;
    this.active = true;
    recognition.start();
  }

  stop() {
    this.active = false;
    this.recognition?.stop();
    this.recognition = undefined;
  }
}
