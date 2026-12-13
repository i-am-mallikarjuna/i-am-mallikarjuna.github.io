import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme';

const respondWith = (defaultTheme: string | null) =>
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ defaultTheme })));

describe('ThemeService', () => {
  let service: ThemeService;

  beforeEach(() => {
    localStorage.clear();
    service = TestBed.inject(ThemeService);
  });

  afterEach(() => vi.restoreAllMocks());

  it('falls back to Batman, ignoring themes auto-saved under the old key', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    localStorage.setItem('user-theme', 'developer');
    await service.init();
    expect(service.currentThemeId()).toBe('batman');
    expect(document.body.classList).toContain('theme-batman');
  });

  it("applies and caches the admin's site default", async () => {
    respondWith('ironman');
    await service.init();
    expect(service.currentThemeId()).toBe('ironman');
    expect(localStorage.getItem('site-default-theme')).toBe('ironman');
  });

  it("keeps the visitor's own pick over the site default", async () => {
    respondWith('ironman');
    service.choose('light');
    await service.init();
    expect(service.currentThemeId()).toBe('light');
    expect(document.body.style.colorScheme).toBe('light');

    service.clearChoice();
    expect(service.currentThemeId()).toBe('ironman');
  });

  it('ignores an unknown site default', async () => {
    respondWith('not-a-theme');
    await service.init();
    expect(service.currentThemeId()).toBe('batman');
    expect(localStorage.getItem('site-default-theme')).toBeNull();
  });
});
