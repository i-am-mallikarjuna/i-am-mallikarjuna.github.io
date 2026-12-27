import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { getSiteSettings, postToApi } from '../../core/data/api';
import { AuthService } from '../../core/services/auth';
import { Reveal } from '../../shared/reveal/reveal';

// Shown pinned until the admin saves a pin list on the backend.
export const DEFAULT_PINS = ['mini-projects/PatternRecognition.html'];

// Games live in the separate retro-games repo, served by its own GitHub Pages site.
const GAMES = 'https://i-am-mallikarjuna.github.io/retro-games';

@Component({
  selector: 'app-playground',
  standalone: true,
  imports: [MatIconModule, Reveal],
  templateUrl: './playground.html',
  styleUrl: './playground.scss',
})
export class Playground implements OnInit {
  private auth = inject(AuthService);
  private router = inject(Router);

  readonly projects = [
    { emoji: '🌌', title: 'Starship Tunnel 3D', path: `${GAMES}/Starship%20Tunnel%203D.html`, description: '3D neon remake of the cave shooter, with portals between missions.' },
    { emoji: '💠', title: 'Arc Reactor', path: `${GAMES}/arc-reactor/`, description: 'Animated 3D arc reactor built in the three.js editor.' },
    { emoji: '🛰️', title: 'Starship Tunnel', path: `${GAMES}/Starship%20Tunnel.html`, description: 'Retro cave shooter inspired by the Nokia 2600 classic.' },
    { emoji: '🚀', title: '3D Cosmic Arcade Shooter', path: `${GAMES}/3D%20Cosmic%20Arcade%20Shooter.html`, description: 'A 3D arcade space shooter game.' },
    { emoji: '🛸', title: '3D Drone Light Show Generator', path: `${GAMES}/3D%20Drone%20Light%20Show%20Generator.html`, description: 'Create and watch 3D drone light shows.' },
    { emoji: '🐍', title: 'Neon Snake 3D', path: `${GAMES}/Neon%20Snake%203D.html`, description: 'The classic snake game in neon 3D.' },
    { emoji: '🏒', title: 'Neon Table Hockey', path: `${GAMES}/Neon%20Table%20Hockey.html`, description: 'A glowing neon air hockey game.' },
    { emoji: '🔮', title: 'Pattern Recognition', path: 'mini-projects/PatternRecognition.html', description: 'Draw a letter, number or doodle (fish, house, sun…) and watch it get recognized.' },
    { emoji: '🌳', title: 'Digital Wish Tree', path: 'mini-projects/DigitalWishTree.html', description: 'An interactive digital tree for sharing wishes.' },
    { emoji: '👻', title: 'Boo', path: 'mini-projects/Boo.html', description: 'A playful interactive experience.' },
    { emoji: '🕳️', title: 'Funny Black Holes', path: 'mini-projects/FunnyBlackHoles.html', description: 'A cosmic journey into gravitational anomalies.' },
    { emoji: '🎂', title: 'Happy Birthday Tuffy', path: 'mini-projects/HappyBirthdayTuffy.html', description: 'A celebratory personalized birthday page.' },
    { emoji: '🎉', title: 'Happy Birthday Yaari', path: 'mini-projects/HappyBirthdayYaari.html', description: 'A friendly and colorful birthday celebration.' },
    { emoji: '🎈', title: 'HBD Dosthi', path: 'mini-projects/HBD(Dosthi).html', description: 'A heartfelt birthday tribute to a friend.' },
    { emoji: '🪔', title: 'Happy Diwali', path: 'mini-projects/HappyDiwali.html', description: 'A festive celebration of the festival of lights.' },
    { emoji: '🎆', title: 'Happy New Year', path: 'mini-projects/HappyNewYear.html', description: 'A sparkling celebration of the new year.' },
    { emoji: '📷', title: 'OpenCam', path: 'mini-projects/Open-cam.html', description: 'Experimental camera access and manipulation.' },
    { emoji: '✨', title: 'Particles Touching', path: 'mini-projects/ParticlesTouching.html', description: 'An interactive particle physics simulation.' },
    { emoji: '🙈', title: 'PeekaBoo', path: 'mini-projects/PeekaBoo.html', description: 'A whimsical hide-and-seek interactive experience.' },
    { emoji: '🐼', title: 'Plants Panda', path: 'mini-projects/Plants-Panda.html', description: 'A cute interactive panda and plant simulation.' },
    { emoji: '❤️', title: 'Beating Heart', path: 'mini-projects/beating-heart.html', description: 'A rhythmic animation of a beating heart.' },
    { emoji: '🧸', title: 'Button Bear', path: 'mini-projects/button-bear.html', description: 'An adorable interactive bear button.' },
    { emoji: '🌀', title: 'Circle Lines', path: 'mini-projects/circleLines.html', description: 'A geometric exploration of lines and circles.' },
    { emoji: '💡', title: 'Glowing Text', path: 'mini-projects/glowingText.html', description: 'An experiment in neon and glowing typography.' },
    { emoji: '🫧', title: 'Popping Bubbles', path: 'mini-projects/popingBubbles.html', description: 'A satisfying interactive bubble popping game.' },
    { emoji: '🪐', title: 'Space Globe', path: 'mini-projects/Space-globe.html', description: 'A 3D-like exploration of a celestial sphere.' },
    { emoji: '🙏', title: 'Thank You', path: 'mini-projects/thank-you.html', description: 'A minimal and elegant thank you page.' },
    { emoji: '📳', title: 'Vibrate', path: 'mini-projects/vibrate.html', description: 'Testing the Vibration API for mobile haptics.' },
    { emoji: '🎋', title: 'Wish Panda', path: 'mini-projects/wishPanda.html', description: 'A whimsical panda-themed wishing well.' },
    { emoji: '💫', title: 'You Are', path: 'mini-projects/you-are.html', description: 'A poetic interactive experience.' },
  ];

  readonly query = signal('');
  readonly pinned = signal<string[]>(DEFAULT_PINS);
  readonly isAdmin = signal(false);
  readonly isSaving = signal(false);
  readonly message = signal<{ text: string; error?: boolean } | null>(null);

  // Pinned items come first, in the order they were pinned; search still applies to both groups.
  readonly filteredProjects = computed(() => {
    const q = this.query().trim().toLowerCase();
    const matches = q
      ? this.projects.filter((p) => `${p.title} ${p.description}`.toLowerCase().includes(q))
      : this.projects;
    const pins = this.pinned();
    const rank = (path: string) => {
      const i = pins.indexOf(path);
      return i === -1 ? pins.length : i;
    };
    return [...matches].sort((a, b) => rank(a.path) - rank(b.path));
  });

  async ngOnInit() {
    this.auth.isLoggedIn().then((ok) => this.isAdmin.set(ok));
    try {
      const { pinnedPlayground } = await getSiteSettings();
      if (pinnedPlayground) this.pinned.set(pinnedPlayground);
    } catch {
      // Keep the default pins when the settings endpoint is unreachable.
    }
  }

  isPinned(path: string): boolean {
    return this.pinned().includes(path);
  }

  async togglePin(path: string) {
    if (this.isSaving()) return;
    const previous = this.pinned();
    const next = previous.includes(path) ? previous.filter((p) => p !== path) : [...previous, path];
    this.pinned.set(next);
    this.isSaving.set(true);
    this.message.set(null);
    try {
      const res = await postToApi<{ ok: boolean; error?: string }>({
        action: 'setPlaygroundPins',
        token: this.auth.token,
        pins: next,
      });
      if (res.error === 'unauthorized') {
        this.pinned.set(previous);
        this.auth.logout();
        this.isAdmin.set(false);
        this.router.navigate(['/login'], { queryParams: { returnUrl: '/playground' } });
        return;
      }
      if (!res.ok) throw new Error(res.error);
      this.message.set({ text: 'Saved. Everyone will see this order.' });
    } catch {
      this.pinned.set(previous);
      this.message.set({
        text: 'Could not save pins. Make sure the Apps Script backend supports "setPlaygroundPins".',
        error: true,
      });
    } finally {
      this.isSaving.set(false);
    }
  }
}
