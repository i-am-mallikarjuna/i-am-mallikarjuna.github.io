import { Injectable, computed, signal } from '@angular/core';
import { FALLBACK_THEME, LIGHT_THEMES, THEMES } from '../data/themes';
import { getSiteSettings } from '../data/api';

// Only explicit picks are stored; a new key ignores themes auto-saved by older versions.
const CHOICE_KEY = 'theme-choice';
// Last site default seen from the server, so returning visitors get it without waiting.
const SITE_DEFAULT_KEY = 'site-default-theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly themes = THEMES;
  readonly currentThemeId = signal(FALLBACK_THEME);
  readonly currentTheme = computed(
    () => this.themes.find((t) => t.id === this.currentThemeId()) ?? this.themes[0],
  );

  /** Precedence: visitor's own pick, then the admin's site default, then the fallback. */
  async init(): Promise<void> {
    this.apply(this.visitorChoice ?? this.cachedSiteDefault ?? FALLBACK_THEME);
    try {
      const { defaultTheme } = await getSiteSettings();
      this.rememberSiteDefault(defaultTheme);
    } catch {
      // Keep the cached/fallback theme when the settings endpoint is unreachable.
    }
  }

  choose(themeId: string): void {
    localStorage.setItem(CHOICE_KEY, themeId);
    this.apply(themeId);
  }

  /** Drops this browser's own pick so the site default applies again. */
  clearChoice(): void {
    localStorage.removeItem(CHOICE_KEY);
    this.apply(this.cachedSiteDefault ?? FALLBACK_THEME);
  }

  get visitorChoice(): string | null {
    return localStorage.getItem(CHOICE_KEY);
  }

  rememberSiteDefault(themeId: string | null | undefined): void {
    if (!themeId || !this.isKnown(themeId)) return;
    localStorage.setItem(SITE_DEFAULT_KEY, themeId);
    if (!this.visitorChoice) this.apply(themeId);
  }

  isKnown(themeId: string): boolean {
    return this.themes.some((t) => t.id === themeId);
  }

  private get cachedSiteDefault(): string | null {
    return localStorage.getItem(SITE_DEFAULT_KEY);
  }

  private apply(themeId: string): void {
    if (!this.isKnown(themeId)) themeId = FALLBACK_THEME;
    this.currentThemeId.set(themeId);

    document.body.classList.remove(...this.themes.map((t) => `theme-${t.id}`));
    document.body.classList.add(`theme-${themeId}`);
    document.body.style.colorScheme = LIGHT_THEMES.includes(themeId) ? 'light' : 'dark';
  }
}
