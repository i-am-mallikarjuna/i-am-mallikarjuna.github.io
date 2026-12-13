import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth';

// Visitors without a valid token land on Home, so hidden pages look like they don't exist.
export const authGuard: CanActivateFn = async () => {
  const router = inject(Router);
  return (await inject(AuthService).isLoggedIn()) || router.parseUrl('/');
};
