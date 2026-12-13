import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ThoughtsService, UnauthorizedError } from '../../core/services/thoughts';
import { AuthService } from '../../core/services/auth';

@Component({
  selector: 'app-add-content',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './add-content.html',
  styleUrl: './add-content.scss',
})
export class AddContent {
  newText = '';
  isSaving = signal(false);
  error = signal('');
  private thoughtsService = inject(ThoughtsService);
  private auth = inject(AuthService);
  private router = inject(Router);

  async save() {
    if (!this.newText.trim() || this.isSaving()) return;
    this.isSaving.set(true);
    this.error.set('');
    try {
      await this.thoughtsService.saveContent(this.newText);
      this.router.navigate(['/thoughts']);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        this.router.navigate(['/login'], { queryParams: { returnUrl: '/add' } });
        return;
      }
      console.error('Save failed', err);
      this.error.set('Could not save. Please try again.');
    } finally {
      this.isSaving.set(false);
    }
  }

  logout() {
    this.auth.logout();
    this.router.navigate(['/']);
  }
}
