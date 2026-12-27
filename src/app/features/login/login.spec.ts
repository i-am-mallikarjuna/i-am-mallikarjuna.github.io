import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';

import { AuthService } from '../../core/services/auth';
import { Login } from './login';

describe('Login', () => {
  async function loginWith(returnUrl: string) {
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ returnUrl }) } } },
        { provide: AuthService, useValue: { login: vi.fn().mockResolvedValue(undefined) } },
      ],
    }).compileComponents();

    const component = TestBed.createComponent(Login).componentInstance;
    const openPage = vi.spyOn(component as unknown as { openPage: (url: string) => void }, 'openPage').mockImplementation(() => {});
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    component.username = 'admin';
    component.password = 'secret';
    await component.submit();
    return { openPage, navigate };
  }

  it('returns to a mini-project page with a full page load', async () => {
    const { openPage, navigate } = await loginWith('/mini-projects/PatternRecognition.html');
    expect(openPage).toHaveBeenCalledWith('/mini-projects/PatternRecognition.html');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('never leaves the site for look-alike return URLs', async () => {
    const { openPage, navigate } = await loginWith('//evil.example/mini-projects/x.html');
    expect(openPage).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('//evil.example/mini-projects/x.html');
  });
});
