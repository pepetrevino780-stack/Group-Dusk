// Small flat drawings for the loading screen: lands, weather, terms of a race, the secret car.
import type { WeatherId } from '../stage/weather';
import type { Biome } from '../types';

const svg = (body: string, box = '0 0 32 32'): string => `<svg viewBox="${box}" fill="currentColor" aria-hidden="true">${body}</svg>`;
const cloud = '<path d="M8.500 19A5.500 5.500 0 0 1 8.800 8A7.500 7.500 0 0 1 23 8.800A5.200 5.200 0 0 1 23.500 19Z"/>';
const flake = (x: number, y: number, r: number): string => `<path d="M${x} ${y - r}V${y + r}M${x - r * 0.87} ${y - r / 2}L${x + r * 0.87} ${y + r / 2}M${x - r * 0.87} ${y + r / 2}L${x + r * 0.87} ${y - r / 2}" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`;

export const LAND_ICON: Readonly<Record<Biome, string>> = {
  forest: svg('<path d="M11 2L18 13H14.500L20 22H12.800V29H9.200V22H2L7.500 13H4Z"/><path d="M23 9L28 17H25.800L30 24H24.600V29H21.400V24H20L22 21L17.500 14H20Z"/>'),
  desert: svg('<path d="M12 6L23 26H1Z"/><path d="M22 12L31 26H25.500L18.500 14.500Z" opacity=".7"/><circle cx="26" cy="6" r="3.500"/>'),
  snow: svg(`${flake(16, 16, 13)}<path d="M16 7L13 4M16 7L19 4M16 25L13 28M16 25L19 28" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`),
  city: svg('<path fill-rule="evenodd" d="M3 12H12V29H3ZM5.500 15V17.500H9.500V15ZM5.500 20V22.500H9.500V20ZM14 3H22V29H14ZM16.500 6V8.500H19.500V6ZM16.500 11V13.500H19.500V11ZM16.500 16V18.500H19.500V16ZM24 15H30V29H24ZM26 18V20.500H28V18Z"/>'),
  tunnel: svg('<path fill-rule="evenodd" d="M16 3A13 13 0 0 1 29 16V29H3V16A13 13 0 0 1 16 3ZM16 9A7.500 7.500 0 0 0 8.500 16.500V29H23.500V16.500A7.500 7.500 0 0 0 16 9Z"/><path d="M15 14H17V18H15ZM15 21H17V26H15Z"/>'),
  coast: svg('<path d="M2 14C6 10 9 10 12 13C15 16 18 16 21 13C24 10 27 10 30 13V18C27 15 24 15 21 18C18 21 15 21 12 18C9 15 6 15 2 19Z"/><path d="M2 23C6 19 9 19 12 22C15 25 18 25 21 22C24 19 27 19 30 22V27C27 24 24 24 21 27C18 30 15 30 12 27C9 24 6 24 2 28Z"/><circle cx="16" cy="6" r="4"/>'),
  volcano: svg('<path d="M12 12H20L31 29H1Z"/><path d="M15 9C13 6 16 5 15 2C19 4 20 7 17.500 9Z"/><path d="M9.500 9L7 5L11 7ZM22.500 9L25 5L21 7Z"/>'),
  savanna: svg('<path d="M3 12C5 6 11 4 17 5C24 4 29 7 30 12Z"/><path d="M14.500 12H18L17.500 27H14.500ZM14.800 18L8 12H10.500L15 15.500ZM17.700 19L24 12H26.500L18 21.500Z"/><path d="M3 27H29V29.500H3Z"/>'),
};

export const WEATHER_ICON: Readonly<Record<WeatherId, string>> = {
  clear: svg('<circle cx="16" cy="16" r="6.500"/><path d="M16 1V6M16 26V31M1 16H6M26 16H31M5.400 5.400L9 9M23 23L26.600 26.600M5.400 26.600L9 23M23 9L26.600 5.400" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>'),
  rain: svg(`${cloud}<path d="M10 22L8 28M16 22L14 28M22 22L20 28" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/>`),
  storm: svg(`${cloud}<path d="M17 18L11 25H15L13 31L21 23H17L19.500 18Z"/>`),
  fog: svg(`${cloud}<path d="M4 23H26M8 28H29" stroke="currentColor" stroke-width="2.800" stroke-linecap="round"/>`),
  snowfall: svg(`${cloud}<circle cx="9" cy="24" r="2"/><circle cx="16" cy="27" r="2"/><circle cx="23" cy="24" r="2"/>`),
  blizzard: svg(`${flake(9, 10, 6)}<path d="M17 7H28M14 15H30M4 22H24M10 28H29" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/>`),
  sandstorm: svg('<path d="M3 8H24A4 4 0 1 0 20 4M3 15H28M6 22H22A4 4 0 1 1 18 26M2 29H12" fill="none" stroke="currentColor" stroke-width="2.800" stroke-linecap="round"/>'),
  night: svg('<path d="M21 3A13.500 13.500 0 1 0 29 20A11 11 0 0 1 21 3Z"/>'),
  aurora: svg('<path d="M4 26C6 18 4 12 9 4C12 11 10 17 13 24ZM13 26C15 18 14 10 19 3C22 11 19 17 22 25ZM23 25C25 19 24 13 28 7C31 14 28 19 30 25Z"/>'),
  ashfall: svg('<path d="M16 3L24 13H8Z"/><path d="M7 17H11V21H7ZM14 20H18V24H14ZM21 17H25V21H21ZM9 25H13V29H9ZM19 26H23V30H19Z"/>'),
};

export const LOAD_ICON = {
  surface: svg('<path d="M12 3H20L30 29H2Z" opacity=".45"/><path d="M15 5H17V10H15ZM14.700 13H17.300V19H14.700ZM14.200 22H17.800V29H14.200Z"/>'),
  distance: svg('<path fill-rule="evenodd" d="M9 2A7 7 0 0 1 16 9C16 14 9 21 9 21S2 14 2 9A7 7 0 0 1 9 2ZM9 6A3 3 0 1 0 9.010 6Z"/><path d="M9 25H22A4 4 0 0 0 22 17H20" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="4 3"/>'),
  laps: svg('<path d="M27 12A12 12 0 1 0 28 18" fill="none" stroke="currentColor" stroke-width="3.600" stroke-linecap="round"/><path d="M29.500 3V14H18.500Z"/>'),
  night: svg('<path d="M21 3A13.500 13.500 0 1 0 29 20A11 11 0 0 1 21 3Z"/>'),
  target: svg('<path fill-rule="evenodd" d="M16 2A14 14 0 1 1 15.990 2ZM16 6A10 10 0 1 0 16.010 6Z"/><path fill-rule="evenodd" d="M16 9.500A6.500 6.500 0 1 1 15.990 9.500ZM16 13A3 3 0 1 0 16.010 13Z"/>'),
  car: svg('<path fill-rule="evenodd" d="M7.500 6H24.500L28 14L30.500 16V26H27V28.500H22.500V26H9.500V28.500H5V26H1.500V16L4 14ZM9.700 9L7.600 14H24.400L22.300 9ZM5 18V21.500H10V18ZM22 18V21.500H27V18Z"/>'),
  /** A closed crate of a question: never the car itself. */
  secret: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 1L44 12.500V35.500L24 47L4 35.500V12.500Z" fill="#3b1a10" stroke="#ffc62e" stroke-width="2.400"/><path d="M24 6.500L39 15.200V32.800L24 41.500L9 32.800V15.200Z" fill="#ffc62e"/><path d="M24 6.500L39 15.200V32.800L24 41.500Z" fill="#e29a12"/><path d="M17.500 19.500C17.500 15.500 20.300 13 24.200 13C28.200 13 31 15.400 31 18.900C31 23.300 26.300 23.700 26.300 27.200H21.900C21.900 22.200 26.400 22 26.400 19.100C26.400 17.800 25.500 17 24.100 17C22.700 17 21.900 18 21.900 19.500ZM21.700 29.600H26.500V34.400H21.700Z" fill="#2a1250"/></svg>',
} as const;
