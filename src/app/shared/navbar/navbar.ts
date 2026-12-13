import { Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { ThemeService } from '../../core/services/theme';

@Component({
  selector: 'app-navbar',
  imports: [MatButtonModule, MatIconModule, MatMenuModule, RouterLink, RouterLinkActive],
  templateUrl: './navbar.html',
  styleUrl: './navbar.scss',
  host: {
    '[class.scrolled]': 'scrolled()',
    '(window:scroll)': 'onScroll()',
  },
})
export class Navbar implements OnInit {
  private themeService = inject(ThemeService);
  readonly themes = this.themeService.themes;
  readonly currentThemeId = this.themeService.currentThemeId;
  readonly currentTheme = this.themeService.currentTheme;

  readonly sectionLinks = [
    { label: 'Home', href: '#home', icon: 'home' },
    { label: 'Skills', href: '#skills', icon: 'psychology' },
    { label: 'Projects', href: '#projects', icon: 'work' },
  ];

  readonly routeLinks = [
    { label: 'Thoughts', path: '/thoughts', icon: 'lightbulb' },
    { label: 'Contact', path: '/contact', icon: 'mail' },
    { label: 'Playground', path: '/playground', icon: 'widgets' },
  ];

  readonly scrolled = signal(false);
  readonly scrollProgress = signal(0);

  ngOnInit() {
    this.themeService.init();
    this.onScroll();
  }

  onScroll() {
    const doc = document.documentElement;
    const max = doc.scrollHeight - doc.clientHeight;
    this.scrolled.set(doc.scrollTop > 10);
    this.scrollProgress.set(max > 0 ? Math.min(100, (doc.scrollTop / max) * 100) : 0);
  }

  setTheme(themeId: string) {
    this.themeService.choose(themeId);
  }
}
