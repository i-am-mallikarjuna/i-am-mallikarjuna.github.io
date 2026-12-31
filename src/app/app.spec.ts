import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Component } from '@angular/core';
import { App, isLocalHost } from './app';

@Component({ template: '' })
class Blank {}

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([
          { path: '', component: Blank },
          { path: 'thoughts', component: Blank, data: { hideFooter: true } },
        ]),
      ],
    }).compileComponents();
  });

  it('does not log visits from the admin browser', () => {
    localStorage.setItem('no_tracking', '1');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    TestBed.createComponent(App).componentInstance.logVisitorData();
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    localStorage.removeItem('no_tracking');
  });

  it('does not log visits while running locally', () => {
    expect(location.hostname).toBe('localhost');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    TestBed.createComponent(App).componentInstance.logVisitorData();
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    expect(isLocalHost('127.0.0.1')).toBe(true);
    expect(isLocalHost('i-am-mallikarjuna.github.io')).toBe(false);
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the navbar, main content and footer', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-navbar')).toBeTruthy();
    expect(compiled.querySelector('main router-outlet')).toBeTruthy();
    expect(compiled.querySelector('app-footer')).toBeTruthy();
  });

  it('hides the footer on pages that ask for it', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/thoughts');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-footer')).toBeNull();
    await router.navigateByUrl('/');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-footer')).toBeTruthy();
  });
});
