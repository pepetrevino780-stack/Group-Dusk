// The drawings of the main menu: flat shapes in the colour of the text around them.
const svg = (box: string, body: string): string => `<svg viewBox="${box}" fill="currentColor" aria-hidden="true">${body}</svg>`;

/** A waving chequered flag on its pole: 4 x 3 fields along two curves. */
function flag(): string {
  const at = (u: number, v: number): string => {
    const x = 8.5 + u * 21 - v * 2.4;
    const y = 3.4 + v * 15 + Math.sin(u * 5.4 + 0.5) * 1.7 - u * 1.4;
    return `${x.toFixed(1)} ${y.toFixed(1)}`;
  };
  let d = '';
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
    if ((r + c) % 2 === 1) continue;
    const [a, b, t, w] = [c / 4, (c + 1) / 4, r / 3, (r + 1) / 3];
    d += `M${at(a, t)}L${at((a + b) / 2, t)}L${at(b, t)}L${at(b, w)}L${at((a + b) / 2, w)}L${at(a, w)}Z`;
  }
  const rim = [0, 0.25, 0.5, 0.75, 1];
  const edge = `M${rim.map((u) => at(u, 0)).join('L')}L${[...rim].reverse().map((u) => at(u, 1)).join('L')}Z`;
  return svg('0 0 32 32', `<path d="${d}"/><path d="${edge}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8.6 2.6L3 30" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>`);
}

const teeth = Array.from({ length: 8 }, (_v, i) => `<rect x="13.2" y="1.6" width="5.6" height="7" rx="1" transform="rotate(${i * 45} 16 16)"/>`).join('');
const star = (cx: number, cy: number, r: number): string => `M${Array.from({ length: 10 }, (_v, i) => {
  const [q, a] = [i % 2 ? r * 0.46 : r, (i / 10) * Math.PI * 2];
  return `${(cx + q * Math.sin(a)).toFixed(1)} ${(cy - q * Math.cos(a)).toFixed(1)}`;
}).join('L')}Z`;
/** One side of a laurel wreath: leaves along an arc. */
const leaves = Array.from({ length: 6 }, (_v, i) => {
  const a = (200 + i * 25) * (Math.PI / 180); // from the bottom up the left side
  const [x, y] = [20 + Math.sin(a) * 13.5 * -1 * -1, 20 - Math.cos(a) * 13.5];
  return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="2.1" ry="4.5" transform="rotate(${200 + i * 25 + 122} ${x.toFixed(1)} ${y.toFixed(1)})"/><ellipse cx="${(20 + (x - 20) * 0.68).toFixed(1)}" cy="${(20 + (y - 20) * 0.68).toFixed(1)}" rx="1.7" ry="3.4" transform="rotate(${200 + i * 25 + 58} ${(20 + (x - 20) * 0.68).toFixed(1)} ${(20 + (y - 20) * 0.68).toFixed(1)})"/>`;
}).join('');

export const ICON = {
  flag: flag(),
  garage: svg('0 0 32 32', '<path fill-rule="evenodd" d="M16 2.6L30.4 10.4V29.4H26V14.2H6V29.4H1.6V10.4ZM11.4 6.9H20.6V9.6H11.4Z"/><path fill-rule="evenodd" d="M11.2 17H20.8L22.6 21.4L24.2 22.6V28H21.6V29.6H19V28H13V29.6H10.4V28H7.8V22.6L9.4 21.4ZM12.6 18.8L11.5 21.4H20.5L19.4 18.8ZM10 23.4V25.4H12.8V23.4ZM19.2 23.4V25.4H22V23.4Z"/>'),
  watch: svg('0 0 32 32', '<path d="M12 1H20V4.4H12Z"/><path d="M24.4 5.2L28 8.4L25.6 11L22 7.8Z"/><path fill-rule="evenodd" d="M16 5.4A12.6 12.6 0 1 1 15.99 5.4ZM16 9A9 9 0 1 0 16.01 9Z"/><path d="M14.6 11H17.4V17.2H22V20H14.6Z"/>'),
  cup: svg('0 0 32 32', '<path fill-rule="evenodd" d="M8 2.6H24V5H30V9.4C30 14 27 16.8 22.6 17.4C21.4 19.6 19.8 20.9 18 21.4V25H22.6V29.4H9.4V25H14V21.4C12.2 20.9 10.6 19.6 9.4 17.4C5 16.8 2 14 2 9.4V5H8ZM8 8H5V9.6C5 12 6.2 13.5 8.4 14.1C8.1 12.6 8 10.6 8 8ZM24 8C24 10.6 23.9 12.6 23.6 14.1C25.8 13.5 27 12 27 9.6V8Z"/>'),
  days: svg('0 0 32 32', '<path fill-rule="evenodd" d="M7.4 1.6H11.2V5H20.8V1.6H24.6V5H30V30H2V5H7.4ZM5.2 12.6V26.8H26.8V12.6Z"/><path d="M7.6 15H11.2V18.2H7.6ZM14.2 15H17.8V18.2H14.2ZM20.8 15H24.4V18.2H20.8ZM7.6 21H11.2V24.2H7.6ZM14.2 21H17.8V24.2H14.2ZM20.8 21H24.4V24.2H20.8Z"/>'),
  online: svg('0 0 32 32', '<path fill-rule="evenodd" d="M16 1.6A14.4 14.4 0 1 1 15.99 1.6ZM14.6 5.1C12.5 6.3 11 8.7 10.2 11.6H14.6ZM17.4 5.1V11.6H21.8C21 8.7 19.5 6.3 17.4 5.1ZM10.2 6.2C8.1 7.4 6.4 9.3 5.4 11.6H7.4C7.9 9.5 8.9 7.6 10.2 6.2ZM21.8 6.2C23.1 7.6 24.1 9.5 24.6 11.6H26.6C25.6 9.3 23.9 7.4 21.8 6.2ZM4.6 14.4A11.6 11.6 0 0 0 4.6 17.6H6.9A24 24 0 0 1 6.9 14.4ZM9.7 14.4A21 21 0 0 0 9.7 17.6H14.6V14.4ZM17.4 14.4V17.6H22.3A21 21 0 0 0 22.3 14.4ZM25.1 14.4A24 24 0 0 1 25.1 17.6H27.4A11.6 11.6 0 0 0 27.4 14.4ZM5.4 20.4C6.4 22.7 8.1 24.6 10.2 25.8C8.9 24.4 7.9 22.5 7.4 20.4ZM10.2 20.4C11 23.3 12.5 25.7 14.6 26.9V20.4ZM17.4 20.4V26.9C19.5 25.7 21 23.3 21.8 20.4ZM24.6 20.4C24.1 22.5 23.1 24.4 21.8 25.8C23.9 24.6 25.6 22.7 26.6 20.4Z"/>'),
  cart: svg('0 0 32 32', '<path d="M1.4 3H7.2L8.4 7.4H30.4L27 20.4H11.6L12.2 23H27V26H9.6L5 6H1.4Z"/><circle cx="12.8" cy="28.4" r="2.6"/><circle cx="24.2" cy="28.4" r="2.6"/>'),
  gear: svg('0 0 32 32', `${teeth}<path fill-rule="evenodd" d="M16 5.6A10.4 10.4 0 1 1 15.99 5.6ZM16 11.4A4.6 4.6 0 1 0 16.01 11.4Z"/>`),
  star: svg('0 0 32 32', `<path d="${star(16, 17, 15)}"/>`),
  laurel: svg('0 0 40 40', `${leaves}<g transform="matrix(-1 0 0 1 40 0)">${leaves}</g>`),
  gift: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M4 17H36V37H4Z" fill="#8a4ad8"/><path d="M20 17H36V37H20Z" fill="#6f38b8"/><path d="M2 10.6H38V18.4H2Z" fill="#a868f4"/><path d="M20 10.6H38V18.4H20Z" fill="#8a4ad8"/><path d="M16.4 10.6H23.6V37H16.4Z" fill="#ffb04a"/><path d="M20 10.6C12 11.6 7.4 9.4 8 5.6C8.6 1.6 16.6 1.8 20 10.6C23.4 1.8 31.4 1.6 32 5.6C32.6 9.4 28 11.6 20 10.6Z" fill="#ffd27a"/><path d="M20 10.6C15.6 10.4 11.2 8.6 11.6 6.4C12 4.2 17 5 20 10.6C23 5 28 4.2 28.4 6.4C28.8 8.6 24.4 10.4 20 10.6Z" fill="#e8902a"/></svg>',
  coins: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 2L36 20L20 38L4 20Z" fill="#ffd166"/><path d="M20 2L36 20H4Z" fill="#fff0a8"/><path d="M20 2L27 20L20 38L13 20Z" fill="#ffb04a" opacity=".75"/></svg>',
  go: svg('0 0 32 32', '<path d="M2 13H19V5L31 16L19 27V19H2Z"/>'),
  next: svg('0 0 20 32', '<path d="M2 3H10L18.6 16L10 29H2L10.4 16Z"/>'),
} as const;

/** The name of the game: white slanted letters with a chequered flag, the striped sun and dust in orange. */
export const LOGO = `<svg viewBox="0 0 560 250" role="img" aria-label="Group Dusk">
<defs><linearGradient id="lg-w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffdf6"/><stop offset=".62" stop-color="#fff4e0"/><stop offset="1" stop-color="#f4d9b4"/></linearGradient><linearGradient id="lg-s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe49a"/><stop offset="1" stop-color="#ff9a3d"/></linearGradient><clipPath id="lg-c"><path d="M300 0H560V24H300ZM300 30H560V46H300ZM300 53H560V67H300ZM300 75H560V87H300ZM300 96H560V105H300Z"/></clipPath></defs>
<circle cx="428" cy="84" r="72" fill="url(#lg-s)" clip-path="url(#lg-c)"/>
<g transform="skewX(-12) rotate(-4 200 160)">
<g class="lt" font-family="'Russo One',Impact,sans-serif" stroke-linejoin="round"><g fill="#160a2c" stroke="#160a2c" stroke-width="22" transform="translate(6 7)"><text x="66" y="92" font-size="88" textLength="296" lengthAdjust="spacingAndGlyphs">GROUP</text><text x="62" y="208" font-size="134" textLength="372" lengthAdjust="spacingAndGlyphs">DUSK</text></g>
<g fill="#3a1670" stroke="#3a1670" stroke-width="16"><text x="66" y="92" font-size="88" textLength="296" lengthAdjust="spacingAndGlyphs">GROUP</text><text x="62" y="208" font-size="134" textLength="372" lengthAdjust="spacingAndGlyphs">DUSK</text></g>
<g fill="url(#lg-w)"><text x="66" y="92" font-size="88" textLength="296" lengthAdjust="spacingAndGlyphs">GROUP</text><text x="62" y="208" font-size="134" textLength="372" lengthAdjust="spacingAndGlyphs">DUSK</text></g></g>
<path d="M446 112H584V216H446Z" fill="#160a2c" transform="translate(6 7)"/><path d="M446 112H584V216H446Z" fill="#3a1670"/>
<path d="M454 120H485V149H454ZM516 120H547V149H516ZM485 149H516V178H485ZM547 149H576V178H547ZM454 178H485V208H454ZM516 178H547V208H516Z" fill="#ffb04a"/><path d="M485 120H516V149H485ZM547 120H576V149H547ZM454 149H485V178H454ZM516 149H547V178H516ZM485 178H516V208H485ZM547 178H576V208H547Z" fill="#fff4e0"/>
<path d="M40 226H470L456 233H52ZM92 238H380L372 243H100Z" fill="#ffb04a"/></g></svg>`;
