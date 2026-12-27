import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/services/auth';

const MINI_PROJECT_PAGE = /^\/mini-projects\/[\w-]+\.html$/;

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  username = '';
  password = '';
  isLoading = signal(false);
  error = signal('');

  async submit() {
    if (!this.username.trim() || !this.password || this.isLoading()) return;
    this.isLoading.set(true);
    this.error.set('');
    try {
      await this.auth.login(this.username.trim(), this.password);
      const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
      // Mini-project pages are static files outside the router, so they need a full page load.
      // Only same-site /mini-projects/*.html paths are allowed, so this can't redirect elsewhere.
      if (returnUrl && MINI_PROJECT_PAGE.test(returnUrl)) this.openPage(returnUrl);
      else this.router.navigateByUrl(returnUrl?.startsWith('/') ? returnUrl : '/admin');
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Login failed.');
      this.password = '';
    } finally {
      this.isLoading.set(false);
    }
  }

  protected openPage(url: string): void {
    window.location.assign(url);
  }
}
