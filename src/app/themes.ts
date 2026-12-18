import type { ThemeDefinition } from 'uiuiui';
import { t } from './i18n';

export const THEMES: ThemeDefinition[] = [
  { id: 'dark', name: 'Dark', scheme: 'dark' },
  { id: 'light', name: 'Light', scheme: 'light' },
  { id: 'frozen-dark', name: 'Frozen Dark', scheme: 'dark' },
  { id: 'olive', name: 'Olive', scheme: 'dark' },
  { id: 'solarized-warm', name: 'Solarized Warm', scheme: 'light' },
  { id: 'milk-coffee', name: 'Milk Coffee', scheme: 'light' },
  { id: 'dark-coffee', name: 'Dark Coffee', scheme: 'dark' },
  { id: 'dune', name: 'Sandworm', scheme: 'light' },
  { id: 'fellowship', name: 'The Fellowship', scheme: 'dark' },
  { id: 'turtle-svn', name: 'TurtleSVN', scheme: 'light' },
  { id: 'matrix', name: 'Digital Rain', scheme: 'dark' },
  { id: 'matcha', name: 'Matcha', scheme: 'light' },
];

/** Theme ids grouped by base brightness for the palette submenu. */
export const THEME_GROUPS: { label: () => string; ids: string[] }[] = [
  {
    label: () => t('themeGroupLight'),
    ids: [
      'light',
      'solarized-warm',
      'milk-coffee',
      'dune',
      'turtle-svn',
      'matcha',
    ],
  },
  {
    label: () => t('themeGroupDark'),
    ids: [
      'dark',
      'frozen-dark',
      'olive',
      'dark-coffee',
      'fellowship',
      'matrix',
    ],
  },
];
