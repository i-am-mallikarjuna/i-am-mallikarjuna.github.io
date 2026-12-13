import { inject, Injectable } from '@angular/core';
import { THOUGHTS_API_URL, postToApi } from '../data/api';
import { AuthService } from './auth';

export class UnauthorizedError extends Error {}

@Injectable({
  providedIn: 'root',
})
export class ThoughtsService {
  private auth = inject(AuthService);

  async saveContent(text: string): Promise<void> {
    const res = await postToApi<{ ok: boolean; error?: string }>({
      action: 'addThought',
      token: this.auth.token,
      text,
    });
    if (res.ok) return;
    if (res.error === 'unauthorized') {
      this.auth.logout();
      throw new UnauthorizedError('Session expired. Please sign in again.');
    }
    throw new Error('Save failed.');
  }

  async getContent(): Promise<any[]> {
    const response = await fetch(THOUGHTS_API_URL, { method: 'GET', redirect: 'follow' });
    if (!response.ok) {
      throw new Error('Network response was not ok');
    }
    return JSON.parse(await response.text());
  }
}
