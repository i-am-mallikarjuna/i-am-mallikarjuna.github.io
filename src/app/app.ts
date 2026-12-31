import { Component, signal, OnInit, inject } from '@angular/core';
import { RouterOutlet, Router, NavigationEnd, ActivatedRouteSnapshot } from '@angular/router';
import { filter } from 'rxjs';
import { Navbar } from './shared/navbar/navbar';
import { Footer } from './shared/footer/footer';
import { Scene3d } from './shared/scene-3d/scene-3d';
import { isTrackingDisabled } from './core/services/auth';

// Visits while developing on this machine aren't logged.
export const isLocalHost = (hostname: string) => ['localhost', '127.0.0.1', '[::1]', '::1', ''].includes(hostname);

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [Navbar, Footer, RouterOutlet, Scene3d],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App implements OnInit {
  private router = inject(Router);
  private cachedLocationData: any = null;
  readonly reactorSegments = Array.from({ length: 10 }, (_, i) => i * 36);
  // Pages with `data: { hideFooter: true }` in app.routes.ts get more room for their content.
  readonly showFooter = signal(true);

  ngOnInit() {
    // Force refresh if a new version is deployed
    this.checkForUpdates();

    // Log the very first visit
    this.logVisitorData();

    // Log every subsequent route change
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe(() => {
      this.showFooter.set(!this.routeData(this.router.routerState.snapshot.root)['hideFooter']);
      this.logVisitorData();
    });
  }

  private routeData(route: ActivatedRouteSnapshot) {
    while (route.firstChild) route = route.firstChild;
    return route.data;
  }

  async checkForUpdates() {
    try {
      // Fetch version with a timestamp to bypass browser cache
      const response = await fetch(`version.json?t=${Date.now()}`);
      const data = await response.json();
      const currentVersion = data.version;
      const storedVersion = localStorage.getItem('app_version');

      if (storedVersion !== currentVersion) {
        localStorage.setItem('app_version', currentVersion);

        // First-time visitors already have the latest build; only reload returning ones.
        if (storedVersion !== null) {
          console.log('New version detected! Updating...');
          window.location.reload();
        }
      }
    } catch (error) {
      console.error('Version check failed', error);
    }
  }

  logVisitorData() {
    if (isTrackingDisabled() || isLocalHost(location.hostname)) return;
    const sendToSheet = (locationData: any) => {
      const googleScriptUrl = 'https://script.google.com/macros/s/AKfycbzKpuTnVT1O0pb6gz2wiXdVuhvBO-GvhlwG2Kh2EAc5qrSA4G3Ue1MHxnGMoalUuFqNhg/exec';
      const payload = {
        ...locationData,
        routername: this.router.url
      };

      fetch(googleScriptUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    };

    // Use cached data if available to avoid Rate Limiting
    if (this.cachedLocationData) {
      sendToSheet(this.cachedLocationData);
    } else {
      // First time: Fetch the user's IP and Location
      fetch('https://ipapi.co/json/')
        .then(response => response.json())
        .then(locationData => {
          this.cachedLocationData = locationData;
          sendToSheet(locationData);
        })
        .catch(error => console.error('Tracking blocked or failed', error));
    }
  }

  protected readonly title = signal('MyPortfolio-UI');
}
