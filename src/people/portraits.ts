// The rivals as flat drawings, in four moods. Skin, hair, brows, eyes and suits come from identity.ts, so a portrait
// and the driver on the podium are the same person. Drawn for 40 px as well as for 200 px: big shapes first. Pure.
import type { Mood, RivalId } from '../game/grudge';
import { CREAM, IDENTITY, INK, type FigureLook } from './identity';

const css = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
const mix = (c: number, k: number): string => {
  const f = (v: number): number => Math.max(0, Math.min(255, Math.round(v * k)));
  return css((f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255));
};
const poly = (p: string, fill: string, more = ''): string => `<path d="M${p}Z" fill="${fill}"${more}/>`;
const line = (d: string, color: string, w: number): string => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
/** The same drawing on both sides of the nose; x counts outward from the middle. */
const both = (s: string): string => `<g transform="translate(80 0)">${s}</g><g transform="translate(80 0) scale(-1 1)">${s}</g>`;

/** How a mood sits in the face: brow at the nose and outside (down = +), how far the lid comes down, the mouth. */
interface Look {
  inner: number;
  outer: number;
  lid: number;
  mouth: (l: FigureLook) => string;
}
const lip = (l: FigureLook): string => css(l.face.lips);
const LIP = '#33121e';
/** Loud people show their teeth; composed people never do. */
const calm = (l: FigureLook): boolean => l.head === 'silas' || l.head === 'greta';
const LOOKS: Readonly<Record<Mood, Look>> = {
  neutral: {
    inner: 1, outer: 0, lid: 3,
    // A smirk for the cocky, a straight line for the serious
    mouth: (l) => `${line(l.head === 'roxy' || l.head === 'juno' ? 'M69 121Q80 124 89 120Q93 118 95 114' : l.head === 'greta' ? 'M68 119Q80 124 92 119' : 'M69 120.500Q80 122 91 120', LIP, 3)}${line('M75 128Q81 130 87 127.500', lip(l), 3)}`,
  },
  respect: {
    inner: -3, outer: 1, lid: 1.5,
    mouth: (l) => (calm(l)
      ? `${line('M64 115Q70 124 80 124.500Q90 124 96 115', LIP, 3.4)}${line('M73 131Q80 133.500 87 131', lip(l), 3)}`
      : `${poly('63 113Q80 119 97 113L91 125Q80 133 69 125', '#3c0f1a')}${poly('65.5 114.5Q80 119.500 94.500 114.500L92 121Q80 125.500 68 121', '#fffaf2')}${line('M62 112.500Q80 119 98 112.500', LIP, 2.8)}${line('M71 128.500Q80 133.500 89 128.500', lip(l), 2.8)}`),
  },
  angry: { inner: 8, outer: -4, lid: 4, mouth: (l) => `${line('M66 124Q80 114.500 94 124', LIP, 3.2)}${line('M74 129.500Q80 127.500 86 129.500', lip(l), 3)}` },
  revenge: {
    inner: 10, outer: -5, lid: 5.5,
    mouth: (l) => (calm(l)
      ? `${line('M67 122.500L80 118.500L95 121', LIP, 3.4)}${line('M74 128H87', lip(l), 3)}`
      : `${poly('64 116Q80 111 96 116L94 127Q80 122 66 127', '#fffaf2')}${line('M64 121.500Q80 116.500 96 121.500M71.500 114V124.500M80 113V123.500M88.500 114V124.500', '#5a4250', 1.7)}${line('M63.500 116Q80 110.500 96.500 116L94.500 127.500Q80 122 65.500 127.500Z', LIP, 2.8)}`),
  },
};

function head(l: FigureLook, mood: Mood): string {
  const { face: f, skin } = l;
  const w = 36 * f.width;
  const j = 21 * f.jaw;
  const chin = 134 + 5 * f.chin;
  const k = LOOKS[mood];
  const s = css(skin);
  // Neck and its shadow, ears, the face in planes: light from the left
  const neck = `${poly('62 118H98V152L80 164L62 152', mix(skin, 0.86))}${poly('62 124L80 144L98 124V136L80 152L62 136', mix(skin, 0.66))}`;
  const ears = `${poly(`${80 - w + 2} 72L${80 - w - 7} 74L${80 - w - 5} 94L${80 - w + 3} 98`, mix(skin, 0.94))}${poly(`${80 + w - 2} 72L${80 + w + 7} 74L${80 + w + 5} 94L${80 + w - 3} 98`, mix(skin, 0.74))}`;
  const outline = `${80 - w} 46H${80 + w}V96L${80 + j} ${chin - 12}L${80 + 10} ${chin}H${80 - 10}L${80 - j} ${chin - 12}L${80 - w} 96`;
  const planes = `${poly(outline, s)}${poly(`80 46H${80 + w}V96L${80 + j} ${chin - 12}L90 ${chin}H80`, mix(skin, 0.88))}${poly(`${80 + w} 74V96L${80 + j} ${chin - 12}L${80 + j - 2} 108`, mix(skin, 0.76))}${poly(`${80 - w} 84V96L${80 - j} ${chin - 12}L${80 - j + 1} 110`, mix(skin, 0.93))}${poly(`${80 - j + 4} ${chin - 9}L90 ${chin}H70`, mix(skin, 0.9))}`;
  // Nose: one lit plane, one in shade, the wing
  const n = f.nose;
  const nose = `${poly(`80 76L${80 + 9 * n} 102L80 106`, mix(skin, 0.72))}${poly(`80 78L${80 - 5 * n} 101L80 106`, mix(skin, 1.06))}${poly(`${80 - 8 * n} 103L80 108L${80 + 9 * n} 102L${80 + 4 * n} 107H${80 - 4 * n}`, mix(skin, 0.58))}`;
  // Eyes: white, iris, pupil, light; the lid comes down with the mood
  const e = f.eye;
  const up = Math.sin(f.slant) * 9;
  const top = 74.5 - 1.5 * e;
  const eye = `${poly(`9 ${84}L14 ${top}L${23 * e} ${top + 0.5 - up / 2}L${30 * e} ${82 - up}L23 ${88 - up / 3}L14 88.5`, '#fdf8f2')}<circle cx="18.500" cy="81.500" r="${5.6 * e}" fill="${css(f.iris)}"/><circle cx="18.500" cy="81.500" r="${3 * e}" fill="#0c0810"/><circle cx="16.300" cy="79.200" r="1.500" fill="#fff"/>${poly(`6 84L12 ${top - 4}L${25 * e} ${top - 4}L${33 * e} ${82 - up}L${24 * e} ${top + k.lid + 1 - up / 2}L13 ${top + k.lid + 1}`, mix(skin, 0.8))}${line(`M8 84L13.500 ${top + k.lid}L${24 * e} ${top + k.lid - up / 2}L${31.500 * e} ${82 - up}`, css(INK), 3)}`;
  const bw = 3.4 * f.brow;
  const by = 63;
  const brow = poly(`6 ${by - bw + k.inner}L20 ${by - bw - 2 + (k.inner + k.outer) / 2}L34 ${by - 1 + k.outer - up / 2}L33 ${by + 2 + k.outer - up / 2}L20 ${by + bw - 1 + (k.inner + k.outer) / 2}L7 ${by + bw + k.inner}`, css(f.browColor));
  return `${neck}${ears}${planes}${nose}${both(eye)}${both(brow)}${k.mouth(l)}`;
}

/** Shoulders in the race suit: collar, zip, patch and the cut of the suit. */
function suit(l: FigureLook, word: string): string {
  const { main, second, third, cut } = l.suit;
  const [m, s, t] = [css(main), css(second), css(third)];
  const shape = '10 180L26 154L58 140H102L134 154L150 180';
  const right = '80 140H102L134 154L150 180H80';
  let p = '';
  if (cut === 'split') p = poly('80 140H58L26 154L10 180H80', s);
  if (cut === 'yoke') p = `${poly('58 140H102L134 154L142 166H18L26 154', s)}`;
  if (cut === 'centre') p = `${poly('58 140H102L134 154L139 162H112L104 180H56L48 162H21L26 154', t)}${poly('60 140H100L106 180H54', s)}`;
  if (cut === 'hood') p = `${poly('56 142H104L108 180H52', css(CREAM))}`;
  if (cut === 'sash') p = `${poly('58 140H102L134 154L139 162L112 156H48L21 162L26 154', s)}${poly('48 156H112L114 161H46', t)}`;
  const sleeves = cut === 'split' ? '' : `${poly('26 154L10 180H28L34 158', cut === 'centre' || cut === 'hood' || cut === 'yoke' ? s : mix(second, 1))}${poly('134 154L150 180H132L126 158', cut === 'centre' || cut === 'hood' || cut === 'yoke' ? s : mix(second, 1))}`;
  const collar = `${poly('58 142L62 128L80 154L74 160', t)}${poly('102 142L98 128L80 154L86 160', mix(third, 0.82))}`;
  const zip = line('M80 158V180', cut === 'hood' ? mix(second, 1) : mix(main, 0.45), 2);
  const patch = word === '' ? '' : `<rect x="94" y="164" width="${8 + word.length * 4.6}" height="11" fill="${css(CREAM)}"/><text x="${98 + word.length * 2.3}" y="173" text-anchor="middle" font-family="'Russo One',sans-serif" font-size="8.500" fill="${css(INK)}">${word}</text>`;
  return `${poly(shape, m)}${p}${sleeves}${poly(right, '#00000024')}${collar}${zip}${patch}`;
}

const back = (a: string, b: string): string => `<rect width="160" height="180" fill="${a}"/>${poly('0 128L160 48V180H0', b)}${poly('0 156L160 84V96L0 168', '#ffffff0d')}`;
const glasses = (c: string, w: number, h: number, sw: number): string => {
  const x = 20 - w / 2;
  const y = 81 - h / 2;
  return `${both(`<path d="M${x + 3} ${y}H${x + w - 3}L${x + w} ${y + 4}V${y + h - 5}L${x + w - 5} ${y + h}H${x + 4}L${x} ${y + h - 5}V${y + 4}Z" fill="#ffffff1c" stroke="${c}" stroke-width="${sw}" stroke-linejoin="round"/>${line(`M${x + w} ${y + 6}L38 ${y + 4}`, c, sw * 0.9)}`)}${line(`M${80 - x} ${y + 6}Q80 ${y + 2} ${80 + x} ${y + 6}`, c, sw)}`;
};

const ART: Readonly<Record<RivalId, (l: FigureLook, mood: Mood) => string>> = {
  // Dark hair to the shoulders, yellow band with goggles, red streak, plaster
  roxy: (l, m) => {
    const [h, r, y] = [css(l.hair), css(l.hair2), css(l.suit.third)];
    return `${back('#5a1a3a', '#7a2440')}${poly('38 58L30 132L42 124L46 146L58 132L60 60', h)}${poly('122 58L132 134L119 124L114 146L102 132L100 60', mix(l.hair, 0.8))}${suit(l, 'KITE')}${head(l, m)}
${poly('43 50L36 96L42 116L52 92L50 54', mix(l.hair, 1.35))}${poly('117 50L125 96L118 116L108 92L110 54', h)}
${poly('40 44L30 22L48 28L48 8L64 24L74 4L82 26L86 46', h)}${poly('48 28L48 8L60 30M64 24L74 4L78 30', mix(l.hair, 1.5))}${poly('78 30L88 2L98 22L118 6L114 26L134 24L120 46H80', r)}${poly('98 22L118 6L112 34L134 24L120 46H96', mix(l.hair2, 0.8))}
${poly('39 42Q80 26 121 42V56Q80 40 39 56', y)}${poly('80 34.500Q102 34.500 121 42V56Q102 48.500 80 48', mix(l.suit.third, 0.8))}
${poly('48 38L76 33L78 50L52 54L47 49', css(INK))}${poly('112 38L84 33L82 50L108 54L113 49', css(INK))}${poly('53 41L72 37.500L73 47L55 49.500', '#5a3a7a')}${poly('107 41L88 37.500L87 47L105 49.500', '#46296a')}${poly('56 42L63 40.500L59 47.500L56 48', '#ffffff66')}
<g transform="rotate(42 103 102)"><rect x="95" y="99" width="16" height="6" rx="1.500" fill="#fff4e0"/><rect x="100" y="99" width="6" height="6" fill="#e2cba8"/></g>`;
  },
  // Silver hair swept to his right, black glasses, navy front
  silas: (l, m) => {
    const [h, d] = [css(l.hair), css(l.hair2)];
    return `${back('#16305e', '#1f4480')}${suit(l, 'OKTRA')}${head(l, m)}
${poly('46 46L41 78L47 74L52 54', d)}${poly('114 46L119 78L113 74L108 54', mix(l.hair2, 0.86))}
${poly('113 62L118 34L106 16L94 20L84 8L70 17L56 10L54 22L38 20L43 32L28 38L40 45L36 58L50 52L62 58L72 47L88 53L100 44', h)}${poly('113 62L118 34L106 16L94 20L84 8L86 26L96 34L88 53L100 44', d)}${poly('84 8L70 17L56 10L54 22L38 20L43 32L62 26L80 24', '#ffffff80')}${line('M50 46L66 33L86 31M66 50L78 39L96 38', mix(l.hair2, 0.86), 2)}
${glasses(css(INK), 27, 19, 4)}`;
  },
  // Angular orange hair in two tufts, freckles, green hood
  wren: (l, m) => {
    const [h, d, g] = [css(l.hair), css(l.hair2), css(l.suit.main)];
    return `${back('#1f3a2a', '#2c5a3f')}${poly('24 164L34 96L50 60H110L126 96L136 164', '#1b3325')}${poly('34 60L28 116L42 104L48 126L58 100V60', d)}${poly('126 60L132 116L118 104L112 126L102 100V60', mix(l.hair2, 0.82))}${suit(l, 'KITE')}
${poly('28 158L40 126L60 136L70 160L44 154', g)}${poly('132 158L120 126L100 136L90 160L116 154', mix(l.suit.main, 0.82))}${line('M66 154L64 176M94 154L96 176', css(l.suit.third), 2.6)}${head(l, m)}
${poly('42 72L30 50L40 46L30 6L62 30H98L130 6L120 46L130 50L118 72L112 50H48', h)}${poly('80 30H98L130 6L120 46L130 50L118 72L112 50H80', d)}${poly('30 6L62 30L46 44', mix(l.hair2, 0.86))}${poly('130 6L98 30L114 44', mix(l.hair2, 0.74))}
${poly('44 48H116L110 62L102 52L94 66L84 53L74 68L66 53L56 64L50 53', h)}${poly('80 48H116L110 62L102 52L94 66L84 53L80 59', d)}
${poly('42 60L40 92L50 74L50 54', h)}${poly('118 60L120 92L110 74L110 54', d)}
<g fill="#c4703a">${both('<circle cx="21" cy="97" r="2"/><circle cx="28" cy="94" r="2"/><circle cx="27" cy="101" r="2"/><circle cx="17" cy="103" r="1.700"/>')}</g>`;
  },
  // Violet quiff, yellow headphones with a microphone, one half violet
  juno: (l, m) => {
    const [q, s] = [css(l.hair2), css(l.hair)];
    return `${back('#3a1466', '#5a1f9a')}${suit(l, 'OKTRA')}${head(l, m)}
${poly('44 52L43 70L50 60L52 48', s)}${poly('116 52L117 70L110 60L108 48', mix(l.hair, 0.8))}
${line('M37 78Q30 18 80 18Q130 18 123 78', css(INK), 8)}${line('M47 34Q62 18 80 18Q98 18 113 34', '#ffe14a', 4)}
${poly('46 56L44 32L58 14L64 24L76 2L84 16L104 0L106 14L128 8L116 30L118 54L104 46L58 46', q)}${poly('84 16L104 0L106 14L128 8L116 30L118 54L104 46L86 46L98 26', '#8a3ae0')}${line('M58 40L72 18M76 40L90 16M96 40L112 18', '#7a34c8', 2.4)}
<rect x="24" y="66" width="19" height="35" rx="7" fill="${css(INK)}"/><rect x="21" y="69" width="16" height="29" rx="6" fill="#ffe14a"/><rect x="117" y="66" width="19" height="35" rx="7" fill="${css(INK)}"/><rect x="123" y="69" width="16" height="29" rx="6" fill="#d8b22c"/>${line('M126 98Q124 122 104 123', css(INK), 3.6)}<rect x="96" y="119" width="11" height="8" rx="3" fill="${css(INK)}"/>`;
  },
  // White curls, red glasses, lines of a good many years, a lilac scarf over purple
  greta: (l, m) => {
    const [h, d] = [css(l.hair), css(l.hair2)];
    const c = (x: number, y: number, r: number, fill: string): string => poly([0, 1, 2, 3, 4, 5, 6].map((i) => `${(x + r * Math.sin(i * 0.9 + x)).toFixed(1)} ${(y + r * Math.cos(i * 0.9 + x)).toFixed(1)}`).join('L'), fill);
    const s = css(l.suit.third);
    return `${back('#3e1a4c', '#5c2358')}${[[34, 60, 20], [32, 88, 19], [40, 112, 15], [54, 30, 21]].map(([x = 0, y = 0, r = 0]) => c(x, y, r, h)).join('')}${[[126, 60, 20], [128, 88, 19], [120, 112, 15], [106, 30, 21]].map(([x = 0, y = 0, r = 0]) => c(x, y, r, d)).join('')}${suit(l, '')}${head(l, m)}
${c(80, 22, 21, h)}${[[46, 46, 14], [58, 36, 14], [70, 42, 12]].map(([x = 0, y = 0, r = 0]) => c(x, y, r, '#fffaf2')).join('')}${[[86, 42, 12], [101, 37, 14], [114, 46, 14]].map(([x = 0, y = 0, r = 0]) => c(x, y, r, h)).join('')}
${both(line('M22 101Q26 108 23 117M37 78L42 75', mix(l.skin, 0.7), 2.2))}${glasses('#e8362a', 30, 23, 4.6)}
${poly('48 128L80 148L112 128L120 146L82 168L40 146', s)}${poly('80 148L112 128L120 146L82 168', mix(l.suit.third, 0.86))}${poly('86 160L104 152L108 180H84', s)}${poly('97 156L104 152L108 180H98', mix(l.suit.third, 0.86))}`;
  },
};

/** Our own flat drawing of a rival. */
export function portrait(id: RivalId, mood: Mood): string {
  return `<svg viewBox="0 0 160 180" aria-hidden="true">${ART[id](IDENTITY[id], mood)}</svg>`;
}
