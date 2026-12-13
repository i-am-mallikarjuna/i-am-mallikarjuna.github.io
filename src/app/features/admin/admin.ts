import { Component, OnInit, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { getSiteSettings, postToApi } from '../../core/data/api';
import { AuthService } from '../../core/services/auth';
import { ThemeService } from '../../core/services/theme';

@Component({
  selector: 'app-admin',
  imports: [MatIconModule, RouterLink],
  templateUrl: './admin.html',
  styleUrl: './admin.scss',
})
export class Admin implements OnInit {
  private auth = inject(AuthService);
  private router = inject(Router);
  readonly theme = inject(ThemeService);

  readonly siteDefault = signal<string | null>(null);
  readonly selected = signal<string | null>(null);
  readonly hasOwnPick = signal(!!this.theme.visitorChoice);
  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  readonly message = signal<{ text: string; error?: boolean } | null>(null);

  async ngOnInit() {
    try {
      const { defaultTheme } = await getSiteSettings();
      const current = defaultTheme && this.theme.isKnown(defaultTheme) ? defaultTheme : null;
      this.siteDefault.set(current);
      this.selected.set(current);
    } catch {
      this.message.set({ text: 'Could not load the current default theme.', error: true });
    } finally {
      this.isLoading.set(false);
    }
  }

  async saveDefault() {
    const themeId = this.selected();
    if (!themeId || this.isSaving()) return;
    this.isSaving.set(true);
    this.message.set(null);
    try {
      const res = await postToApi<{ ok: boolean; error?: string }>({
        action: 'setSettings',
        token: this.auth.token,
        defaultTheme: themeId,
      });
      if (res.error === 'unauthorized') {
        this.auth.logout();
        this.router.navigate(['/login'], { queryParams: { returnUrl: '/admin' } });
        return;
      }
      if (!res.ok) throw new Error();
      this.siteDefault.set(themeId);
      this.theme.rememberSiteDefault(themeId);
      this.message.set({ text: 'Saved. New visitors will now see this theme.' });
    } catch {
      this.message.set({ text: 'Could not save. Please try again.', error: true });
    } finally {
      this.isSaving.set(false);
    }
  }

  useSiteDefaultHere() {
    this.theme.clearChoice();
    this.hasOwnPick.set(false);
  }

  logout() {
    this.auth.logout();
    this.router.navigate(['/']);
  }
}
