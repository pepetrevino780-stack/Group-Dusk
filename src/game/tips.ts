// Tips for the loading screen: short, true, and about the race that is coming. Pure.
import type { Drive } from '../car/carDefs';
import type { Biome, Ground } from '../types';
import type { RivalId } from './grudge';

export interface TipContext {
  biome: Biome;
  grounds: readonly Ground[];
  drive: Drive;
  jumps: boolean;
  sides: number;
  laps: number;
  night: boolean;
  /** Owns nitro. */
  nitro: boolean;
  rivals: readonly RivalId[];
  duel: boolean;
  /** Something is hidden here and not found yet. */
  egg: boolean;
  touch: boolean;
  easy: boolean;
  line: boolean;
  /** Finished races so far. */
  races: number;
}

export interface Tip {
  id: string;
  tag: string;
  /** [KEY] is drawn as a key. */
  text: string;
  touch?: string;
  /** Only for races like this one. Without it: always true. */
  when?: (c: TipContext) => boolean;
  /** For the first races, in this order. */
  early?: number;
}

const on = (...g: Ground[]) => (c: TipContext): boolean => g.some((x) => c.grounds.includes(x));
const meets = (id: RivalId) => (c: TipContext): boolean => c.rivals.includes(id);

export const TIPS: readonly Tip[] = [
  // First races
  { id: 'flat', tag: 'FULL SPEED', early: 0, when: (c) => c.easy, text: 'Keep the gas down. Every bend is wide enough to take flat out, so just steer.' },
  { id: 'brake', tag: 'CORNERS', early: 0, when: (c) => !c.easy, text: 'Brake in a straight line, then turn. The tyres cannot do both at full strength.' },
  { id: 'line', tag: 'RACING LINE', early: 1, when: (c) => c.line, text: 'Green line: full gas. Yellow: ease off. Red: brake.' },
  { id: 'reset', tag: 'STUCK?', early: 2, text: 'Upside down or lost? The car goes back to the last checkpoint by itself. [R] restarts the whole race.', touch: 'Upside down or lost? The car goes back to the last checkpoint by itself. The round arrow restarts the whole race.' },
  { id: 'drift', tag: 'DRIFT', early: 3, text: 'Turn and tap [SPACE] to start a drift. Keep steering into the corner and stay on the gas to hold it.', touch: 'Turn and tap the handbrake to start a drift. Keep steering into the corner and stay on the gas to hold it.' },
  { id: 'nitro', tag: 'NITRO', early: 4, when: (c) => c.nitro, text: 'Hold [SHIFT] or [E] for nitro. It builds up, so press it as you leave the corner, not in the middle.', touch: 'Hold NITRO as you leave the corner. It builds up, so do not wait for the straight.' },
  // Driving
  { id: 'hold', tag: 'DRIFT', text: 'The longer you hold a drift, the bigger the push when you straighten up on the gas.' },
  { id: 'refill', tag: 'NITRO', when: (c) => c.nitro, text: 'Sliding and sitting in a slipstream both refill nitro faster.' },
  { id: 'out', tag: 'CORNERS', text: 'A light touch is enough at full speed. Steer early, then let the car settle.' },
  { id: 'wide', tag: 'CORNERS', text: 'Start wide, touch the inside, let the car run wide again. Same corner, more speed.' },
  { id: 'lift', tag: 'GAS', text: 'Running wide? Lift for a moment. Engine braking puts weight on the front tyres and the nose comes back.' },
  { id: 'tow', tag: 'SLIPSTREAM', when: (c) => c.rivals.length > 0, text: 'Tuck in right behind a rival on a straight. The tow makes you faster, then pull out and pass.' },
  { id: 'clean', tag: 'COINS', text: 'A race without a crash pays extra. So does every second in the lead.' },
  { id: 'dents', tag: 'DAMAGE', text: 'Hard hits cost engine power for the rest of the race. The panel on the left shows where you are hurt.' },
  { id: 'map', tag: 'MAP', text: 'Yellow and red on the map are the bends. Look down on the straights, not in the bend.' },
  { id: 'behind', tag: 'COMEBACK', when: (c) => c.rivals.length > 0, text: 'Fallen back? You get a little extra power until you catch the pack. So do they.' },
  { id: 'camera', tag: 'CAMERA', text: 'Press [C] to change the camera. The view from behind shows the most road, the one inside is the bravest.', touch: 'Tap the camera button to change the view. The one from behind shows the most road.' },
  // The road
  { id: 'mud', tag: 'MUD', when: on('mud'), text: 'Mud ahead. It has the least grip of all, so start turning a little earlier than usual.' },
  { id: 'sand', tag: 'SAND', when: on('sand'), text: 'Sand drags the car down when you lift. Keep the gas steady and carry your speed.' },
  { id: 'snow', tag: 'SNOW', when: on('snow'), text: 'On snow it takes nearly twice as far to stop as on tarmac. Slides are wide, so start them early.' },
  { id: 'dirt', tag: 'DIRT', when: on('dirt'), text: 'Dirt slides a touch more than gravel. Good news if you like going sideways.' },
  { id: 'change', tag: 'SURFACES', when: (c) => c.grounds.length > 1, text: 'The road changes on this stage. Watch its colour: the grip changes with it.' },
  { id: 'tarmac', tag: 'TARMAC', when: on('tarmac'), text: 'Tarmac grips hardest and stops you shortest. Brake later than you think.' },
  { id: 'jump', tag: 'JUMPS', when: (c) => c.jumps, text: 'Leave a jump with the wheels straight. You can still steer a little in the air.' },
  { id: 'night', tag: 'NIGHT', when: (c) => c.night, text: 'It gets dark out there. Trust the corner signs before you can see the bend.' },
  { id: 'paths', tag: 'SIDE PATHS', when: (c) => c.sides > 0, text: 'Arrow boards mark other ways round. Some are shorter, some are just more fun.' },
  { id: 'laps', tag: 'LAPS', when: (c) => c.laps > 1, text: 'Use the first lap to learn it and the last one to risk it.' },
  { id: 'egg', tag: 'SECRET', when: (c) => c.egg, text: 'Something odd is hidden near this stage. Drive close to it and it is yours.' },
  // The car
  { id: 'fwd', tag: 'FRONT-WHEEL DRIVE', when: (c) => c.drive === 'FWD', text: 'The front wheels pull you out of trouble. Slides stay small, so throw it in early.' },
  { id: 'rwd', tag: 'REAR-WHEEL DRIVE', when: (c) => c.drive === 'RWD', text: 'In a slide your right foot steers: more gas for a bigger angle, less to tuck in.', touch: 'In a slide the gas steers too: more for a bigger angle, less to tuck in.' },
  { id: 'awd', tag: 'FOUR-WHEEL DRIVE', when: (c) => c.drive === 'AWD', text: 'All four wheels pull. Your drifts keep the most speed of anyone out there.' },
  { id: 'sport', tag: 'SPORT HANDLING', when: (c) => !c.easy, text: 'Sport handling has less grip and no safety net. Brake before everybody else does.' },
  // Rivals
  { id: 'roxy', tag: 'ROXY VANCE', when: meets('roxy'), text: 'Hit Roxy and she hits back, next race too. Leave her room and she calms down.' },
  { id: 'silas', tag: 'SILAS WINTER', when: meets('silas'), text: 'Silas hardly makes mistakes, and he is faster when he is angry. Pass him early.' },
  { id: 'wren', tag: 'WREN TULLY', when: meets('wren'), text: 'Lost sight of Wren? She took a side path. Follow her once and you will know it too.' },
  { id: 'juno', tag: 'JUNO CALDER', when: meets('juno'), text: 'Juno hides in your slipstream. Move across before the straight and she has nothing to pull on.' },
  { id: 'greta', tag: 'GRETA MORHOLT', when: meets('greta'), text: 'Greta starts slowly and gets faster all race. Build your gap in the first half.' },
  { id: 'duel', tag: 'DUEL', when: (c) => c.duel, text: 'One against one. No pack to hide in, so a clean run beats a brave one.' },
];

export const tipText = (t: Tip, touch: boolean): string => (touch && t.touch) || t.text;

/** The n-th tip for this race: the basics first, then tips about this race and general ones in turn. */
export function pickTip(c: TipContext, n = 0): Tip {
  const fits = TIPS.filter((t) => !t.when || t.when(c));
  const basics = fits.filter((t) => t.early !== undefined).sort((a, b) => (a.early ?? 0) - (b.early ?? 0));
  const k = c.races + n;
  const first = basics[k];
  if (first && c.races < basics.length) return first;
  const own = fits.filter((t) => t.when && t.early === undefined);
  const common = fits.filter((t) => !t.when || t.early !== undefined);
  const list = own.length > 0 && k % 3 !== 2 ? own : common;
  // Steps of 5 through the list, so tips about one subject do not come in a row.
  const step = list.length % 5 === 0 ? 3 : 5;
  return list[(k * step) % list.length] ?? (TIPS[0] as Tip);
}
