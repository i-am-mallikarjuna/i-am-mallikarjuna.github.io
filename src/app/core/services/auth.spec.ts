import { TestBed } from '@angular/core/testing';
import { AuthService } from './auth';

const tokenWithExp = (exp: number) =>
  btoa(JSON.stringify({ u: 'admin', exp })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') + '.sig';

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(() => {
    localStorage.clear();
    service = TestBed.inject(AuthService);
  });

  it('returns a stored token that has not expired', () => {
    const token = tokenWithExp(Date.now() + 60_000);
    localStorage.setItem('admin_token', token);
    expect(service.token).toBe(token);
  });

  it('clears an expired or malformed token', async () => {
    localStorage.setItem('admin_token', tokenWithExp(Date.now() - 1));
    expect(await service.isLoggedIn()).toBe(false);
    expect(localStorage.getItem('admin_token')).toBeNull();

    localStorage.setItem('admin_token', 'garbage');
    expect(service.token).toBeNull();
    expect(localStorage.getItem('admin_token')).toBeNull();
  });
});
