/** Themes are two independent choices: a color palette and a font pairing. Both live in localStorage. */

export interface Palette {
  id: string;
  name: string;
  description: string;
  /** Background, accent and heart colors, for the picker. */
  swatch: [string, string, string];
  /** The pairing a look is drawn with: a look changes the shapes too (src/styles/looks.css). */
  fonts?: string;
}

export interface FontPairing {
  id: string;
  name: string;
  description: string;
  /** Font of the pairing's name in the picker, as a preview. */
  displayFont: string;
}

export const PALETTES: Palette[] = [
  {
    id: 'machine',
    name: 'Small machine',
    description: 'After Teenage Engineering: keys, red digits, orange lights',
    swatch: ['#0b0b0c', '#ff4b12', '#ff2217'],
    fonts: 'machine',
  },
  {
    id: 'hifi',
    name: 'Hi-fi',
    description: 'A lit tuner dial, blue glass and a red needle',
    swatch: ['#0a0d10', '#7fd4ff', '#ff5a36'],
    fonts: 'dial',
  },
  {
    id: 'sleeve',
    name: 'Blue sleeve',
    description: 'Cobalt, orange and cream, flat and square',
    swatch: ['#0f1c63', '#ff6a2b', '#f7efdd'],
    fonts: 'sleeve',
  },
  {
    id: 'room',
    name: 'Listening room',
    description: 'The page takes the colors of the record in front',
    swatch: ['#101012', '#f5f5f2', '#ff5a78'],
    fonts: 'room',
  },
  {id: 'vinyl', name: 'Vinyl', description: 'Warm black and gold', swatch: ['#0e0c0a', '#f2c14e', '#ff4f6d']},
  {id: 'espresso', name: 'Espresso', description: 'Cream and oxblood', swatch: ['#15110e', '#e0533d', '#ff6b81']},
  {
    id: 'sunset',
    name: '70s sunset',
    description: 'Brown, orange and mustard',
    swatch: ['#22130c', '#f29e4c', '#e8553f'],
  },
  {
    id: 'neon',
    name: 'Neon 80s',
    description: 'Midnight blue, cyan and magenta',
    swatch: ['#0b0820', '#2de2e6', '#ff3cac'],
  },
  {
    id: 'zine',
    name: 'Punk zine',
    description: 'Black, highlighter and hot pink',
    swatch: ['#0b0b0b', '#f5e663', '#ff2e88'],
  },
  {
    id: 'forest',
    name: 'Forest',
    description: 'Deep green, mint and coral',
    swatch: ['#0c1410', '#7ee0a1', '#ff6f61'],
  },
  {
    id: 'midnight',
    name: 'Midnight',
    description: 'Navy, electric blue and pink',
    swatch: ['#0a0f1c', '#5b9dff', '#ff5c8a'],
  },
];

export const FONT_PAIRINGS: FontPairing[] = [
  {
    id: 'poster',
    name: 'Poster',
    description: 'Anton and Inter',
    displayFont: "'Anton', sans-serif",
  },
  {
    id: 'serif',
    name: 'Liner notes',
    description: 'DM Serif Display and Source Serif',
    displayFont: "'DM Serif Display', serif",
  },
  {
    id: 'groovy',
    name: 'Groovy',
    description: 'Shrikhand and Work Sans',
    displayFont: "'Shrikhand', serif",
  },
  {
    id: 'retro',
    name: 'Retro future',
    description: 'Audiowide and Space Grotesk',
    displayFont: "'Audiowide', sans-serif",
  },
  {
    id: 'typewriter',
    name: 'Typewriter',
    description: 'Rubik Mono One and Courier Prime',
    displayFont: "'Rubik Mono One', sans-serif",
  },
  {
    id: 'editorial',
    name: 'Editorial',
    description: 'Playfair Display and Karla',
    displayFont: "'Playfair Display Variable', serif",
  },
  {
    id: 'signage',
    name: 'Signage',
    description: 'Bungee and Rubik',
    displayFont: "'Bungee', sans-serif",
  },
  {
    id: 'machine',
    name: 'Printed',
    description: 'Helvetica Neue and Saira',
    displayFont: "'Helvetica Neue', Helvetica, sans-serif",
  },
  {
    id: 'dial',
    name: 'Dial',
    description: 'Michroma and Archivo',
    displayFont: "'Michroma', sans-serif",
  },
  {
    id: 'sleeve',
    name: 'Heavy',
    description: 'Archivo, wide and black',
    displayFont: "'Archivo Variable', sans-serif",
  },
  {
    id: 'room',
    name: 'Plain',
    description: 'Schibsted Grotesk',
    displayFont: "'Schibsted Grotesk Variable', sans-serif",
  },
];

export const DEFAULT_PALETTE = 'vinyl';
export const DEFAULT_FONTS = 'poster';
const PALETTE_KEY = 'retrospin.palette';
const FONTS_KEY = 'retrospin.font';
/** The single-theme setting of earlier versions, mapped to a palette and a pairing. */
const OLD_THEME_KEY = 'retrospin.theme';
const OLD_THEMES: Record<string, [string, string]> = {
  vinyl: ['vinyl', 'poster'],
  liner: ['espresso', 'serif'],
  sunset: ['sunset', 'groovy'],
  neon: ['neon', 'retro'],
  zine: ['zine', 'typewriter'],
};

function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the choice just won't be remembered.
  }
}

export function storedTheme() {
  const old = OLD_THEMES[read(OLD_THEME_KEY) ?? ''];
  const palette = read(PALETTE_KEY) ?? old?.[0];
  const fonts = read(FONTS_KEY) ?? old?.[1];
  return {
    palette: PALETTES.some(option => option.id === palette) ? (palette as string) : DEFAULT_PALETTE,
    fonts: FONT_PAIRINGS.some(option => option.id === fonts) ? (fonts as string) : DEFAULT_FONTS,
  };
}

/** The other pairings' fonts, loaded when used or previewed. The default one (Poster) comes with the app. */
const FONT_FILES: Record<string, () => Promise<unknown>> = {
  serif: () => import('./fonts/serif.css'),
  groovy: () => import('./fonts/groovy.css'),
  retro: () => import('./fonts/retro.css'),
  typewriter: () => import('./fonts/typewriter.css'),
  editorial: () => import('./fonts/editorial.css'),
  signage: () => import('./fonts/signage.css'),
  machine: () => import('./fonts/machine.css'),
  dial: () => import('./fonts/dial.css'),
  sleeve: () => import('./fonts/sleeve.css'),
  room: () => import('./fonts/room.css'),
};

export async function loadFonts(pairing: FontPairing) {
  try {
    await FONT_FILES[pairing.id]?.();
  } catch {
    // Offline: the system's fonts until the next visit.
  }
}

export function applyTheme(theme: {palette: string; fonts: string}) {
  const root = document.documentElement;
  if (theme.palette === DEFAULT_PALETTE) delete root.dataset.palette;
  else root.dataset.palette = theme.palette;
  if (theme.fonts === DEFAULT_FONTS) delete root.dataset.font;
  else root.dataset.font = theme.fonts;
  const pairing = FONT_PAIRINGS.find(option => option.id === theme.fonts);
  if (pairing) void loadFonts(pairing);
  write(PALETTE_KEY, theme.palette);
  write(FONTS_KEY, theme.fonts);
}
