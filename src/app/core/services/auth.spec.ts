import { TestBed } from '@angular/core/testing';
import { AuthService, isTrackingDisabled } from './auth';

const tokenWithExp = (exp: number) =>
  btoa(JSON.stringify({ u: 'admin', exp })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') + '.sig';

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(() => {
    sessionStorage.clear();
    service = TestBed.inject(AuthService);
  });

  it('returns a stored token that has not expired', () => {
    const token = tokenWithExp(Date.now() + 60_000);
    sessionStorage.setItem('admin_token', token);
    expect(service.token).toBe(token);
  });

  it('clears an expired or malformed token', async () => {
    sessionStorage.setItem('admin_token', tokenWithExp(Date.now() - 1));
    expect(await service.isLoggedIn()).toBe(false);
    expect(sessionStorage.getItem('admin_token')).toBeNull();

    sessionStorage.setItem('admin_token', 'garbage');
    expect(service.token).toBeNull();
    expect(sessionStorage.getItem('admin_token')).toBeNull();
  });

  it('removes a token an older build left in localStorage', () => {
    localStorage.setItem('admin_token', tokenWithExp(Date.now() + 60_000));
    TestBed.resetTestingModule();
    TestBed.inject(AuthService);
    expect(localStorage.getItem('admin_token')).toBeNull();
  });

  it('stops tracking visits from the admin browser after login', async () => {
    localStorage.removeItem('no_tracking');
    const token = tokenWithExp(Date.now() + 60_000);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ ok: true, token })));
    expect(isTrackingDisabled()).toBe(false);

    await service.login('admin', 'secret');
    service.logout();

    expect(isTrackingDisabled()).toBe(true);
    vi.restoreAllMocks();
    localStorage.removeItem('no_tracking');
  });
});
