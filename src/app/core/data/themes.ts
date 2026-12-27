export interface ThemeOption {
  id: string;
  label: string;
  icon: string;
  image?: string;
}

export const THEMES: ThemeOption[] = [
  { id: 'light', label: 'Light Mode', icon: 'light_mode' },
  { id: 'dark', label: 'Dark Mode', icon: 'dark_mode' },
  { id: 'enterprise', label: 'Enterprise Modern', icon: 'business' },
  { id: 'developer', label: 'Developer Dark', icon: 'code' },
  { id: 'minimalist', label: 'Minimalist Swiss', icon: 'layers' },
  { id: 'ironman', label: 'Iron Man', icon: 'rocket_launch', image: 'ironman-arc.png' },
  { id: 'batman', label: 'Batman', icon: 'nightshade', image: 'batman-logo.png' },
  { id: 'doom', label: 'Doctor Doom', icon: 'auto_fix_high', image: 'doom-icon.webp' },
];

// Used when no visitor pick or admin default is known (also the class in index.html).
export const FALLBACK_THEME = 'batman';

export const LIGHT_THEMES = ['light', 'enterprise', 'minimalist'];
