import { Injectable } from '@angular/core';
import { postToApi } from '../data/api';

const TOKEN_KEY = 'admin_token';
// Marks the admin's browser so their own visits aren't tracked (also read by index.html for Analytics).
export const NO_TRACKING_KEY = 'no_tracking';

export function isTrackingDisabled(): boolean {
  try {
    return localStorage.getItem(NO_TRACKING_KEY) === '1';
  } catch {
    return false;
  }
}

interface LoginResponse {
  ok: boolean;
  token?: string;
  error?: 'invalid' | 'locked' | 'not_configured' | string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private verifiedToken: string | null = null;

  // sessionStorage is per tab, so the mini-project pages (opened in new tabs) can't read the token.
  // Older builds kept it in localStorage; clear that copy.
  constructor() {
    localStorage.removeItem(TOKEN_KEY);
  }

  get token(): string | null {
    const token = sessionStorage.getItem(TOKEN_KEY);
    if (!token) return null;
    if (this.expiry(token) <= Date.now()) {
      this.logout();
      return null;
    }
    return token;
  }

  async login(username: string, password: string): Promise<void> {
    const res = await postToApi<LoginResponse>({ action: 'login', username, password });
    if (!res.ok || !res.token) {
      throw new Error(
        res.error === 'locked'
          ? 'Too many failed attempts. Try again in 15 minutes.'
          : res.error === 'invalid'
            ? 'Invalid username or password.'
            : 'Login is not available right now.',
      );
    }
    sessionStorage.setItem(TOKEN_KEY, res.token);
    this.verifiedToken = res.token;
    try {
      localStorage.setItem(NO_TRACKING_KEY, '1');
    } catch {
      // Storage blocked: visits from this browser keep being tracked.
    }
  }

  // Checks the signature with the server once per page load; expiry is checked locally every time.
  async isLoggedIn(): Promise<boolean> {
    const token = this.token;
    if (!token) return false;
    if (token === this.verifiedToken) return true;
    try {
      const res = await postToApi<{ ok: boolean }>({ action: 'verify', token });
      if (res.ok) {
        this.verifiedToken = token;
        return true;
      }
    } catch {
      return false;
    }
    this.logout();
    return false;
  }

  logout(): void {
    sessionStorage.removeItem(TOKEN_KEY);
    this.verifiedToken = null;
  }

  private expiry(token: string): number {
    try {
      const payload = token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
      return Number(JSON.parse(atob(payload)).exp) || 0;
    } catch {
      return 0;
    }
  }
}
