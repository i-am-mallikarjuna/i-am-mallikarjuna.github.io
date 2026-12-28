import { inject, Injectable } from '@angular/core';
import { THOUGHTS_API_URL, postToApi } from '../data/api';
import { AuthService } from './auth';
import type { LinkPreview } from '../../features/add-content/link-card';

export class UnauthorizedError extends Error {}

/** Apps Script stores a thought in one cell; Sheets allows 50,000 characters per cell. */
export const MAX_THOUGHT_LENGTH = 40000;

const clean = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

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

  /** Page title, description and image for a URL, fetched by Apps Script; null when unavailable. */
  async getLinkPreview(url: string): Promise<LinkPreview | null> {
    try {
      const res = await postToApi<Record<string, unknown>>({ action: 'linkPreview', token: this.auth.token, url });
      if (!res['ok']) return null;
      const image = clean(res['image'], 1000);
      const preview = {
        title: clean(res['title'], 200),
        description: clean(res['description'], 300),
        image: /^https?:\/\//i.test(image) ? image : '',
        site: clean(res['site'], 80),
      };
      return preview.title ? preview : null;
    } catch {
      return null;
    }
  }

  async getContent(): Promise<any[]> {
    const response = await fetch(THOUGHTS_API_URL, { method: 'GET', redirect: 'follow' });
    if (!response.ok) {
      throw new Error('Network response was not ok');
    }
    return JSON.parse(await response.text());
  }
}
