// Tips for the loading screen: short, true, and about the race that is coming. Pure.
import type { Drive } from '../car/carDefs';
import type { ZoneKind } from '../stage/course';
import type { WeatherId } from '../stage/weather';
import type { Biome, Difficulty, Ground } from '../types';
import type { RivalId } from './grudge';

export interface TipContext {
  biome: Biome;
  grounds: readonly Ground[];
  drive: Drive;
  jumps: boolean;
  sides: number;
  laps: number;
  night: boolean;
  weather: WeatherId;
  /** What the road goes through: bridge, tunnel, wade ... */
  zones: readonly ZoneKind[];
  /** Driven flat out from start to finish. */
  fast: boolean;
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
  /** Career race against rivals. */
  level?: Difficulty | undefined;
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
const sky = (...w: WeatherId[]) => (c: TipContext): boolean => w.includes(c.weather);
const through = (z: ZoneKind) => (c: TipContext): boolean => c.zones.includes(z);
const meets = (id: RivalId) => (c: TipContext): boolean => c.rivals.includes(id);

export const TIPS: readonly Tip[] = [
  // First races
  { id: 'flat', tag: 'FULL SPEED', early: 0, when: (c) => c.easy && c.fast, text: 'Keep the gas down. Every bend here is wide enough to take flat out, so just steer.' },
  { id: 'brake', tag: 'CORNERS', early: 0, when: (c) => !c.easy || !c.fast, text: 'Brake in a straight line, then turn. The tyres cannot do both at full strength.' },
  { id: 'line', tag: 'RACING LINE', early: 1, when: (c) => c.line, text: 'Green line: full gas. Yellow: ease off. Red: brake.' },
  { id: 'reset', tag: 'STUCK?', early: 2, text: 'Upside down or lost? The car goes back to the last checkpoint by itself. [R] restarts the whole race.', touch: 'Upside down or lost? The car goes back to the last checkpoint by itself. The round arrow restarts the whole race.' },
  { id: 'drift', tag: 'DRIFT', early: 3, text: 'Turn and tap [SPACE] to start a drift. Keep steering into the corner and stay on the gas to hold it.', touch: 'Turn and tap the handbrake to start a drift. Keep steering into the corner and stay on the gas to hold it.' },
  { id: 'nitro', tag: 'NITRO', early: 4, when: (c) => c.nitro, text: 'Hold [SHIFT] or [E] for nitro. It builds up, so press it as you leave the corner, not in the middle.', touch: 'Hold NITRO as you leave the corner. It builds up, so do not wait for the straight.' },
  // Driving
  { id: 'hold', tag: 'DRIFT', text: 'The longer you hold a drift, the bigger the push when you straighten up on the gas.' },
  { id: 'angle', tag: 'DRIFT', text: 'You set the angle. Steer in for more, steer out for less. A big angle turns tighter, a small one keeps more speed.' },
  { id: 'tight', tag: 'DRIFT', when: (c) => !c.fast, text: 'Hairpins go round tighter sideways. Wide, fast bends do not: stay on your tyres there.' },
  { id: 'swing', tag: 'DRIFT', when: (c) => !c.fast, text: 'Two corners in a row? In the drift, steer the other way and tap [SPACE]. The tail swings straight over.', touch: 'Two corners in a row? In the drift, steer the other way and tap the handbrake. The tail swings straight over.' },
  { id: 'refill', tag: 'NITRO', when: (c) => c.nitro, text: 'Sliding and sitting in a slipstream both refill nitro faster.' },
  { id: 'out', tag: 'CORNERS', when: (c) => c.fast, text: 'A light touch is enough at full speed. Steer early, then let the car settle.' },
  { id: 'wide', tag: 'CORNERS', text: 'Start wide, touch the inside, let the car run wide again. Same corner, more speed.' },
  { id: 'notes', tag: 'PACE NOTES', early: 1, when: (c) => !c.fast, text: 'The arrows at the top say what comes next. 1 is a hairpin, 6 is flat out. Red: brake hard. Orange: brake.' },
  { id: 'hairpin', tag: 'HAIRPINS', when: (c) => !c.fast, text: 'Slow in, fast out. Brake until the car turns, then get back on the gas early.' },
  { id: 'esses', tag: 'S-BENDS', when: (c) => !c.fast, text: 'In a row of bends only the last one matters. Give up a little in the first to be straight for the way out.' },
  { id: 'crest', tag: 'CRESTS', when: (c) => !c.fast, text: 'You cannot see behind a crest, but the pace notes can. Straighten the wheels before the top.' },
  { id: 'lift', tag: 'GAS', text: 'Running wide? Lift for a moment. Engine braking puts weight on the front tyres and the nose comes back.' },
  { id: 'tow', tag: 'SLIPSTREAM', when: (c) => c.rivals.length > 0, text: 'Blue air behind a car is its slipstream. Tuck in on a straight and the tow makes you faster, then pull out and pass.' },
  { id: 'catch', tag: 'CATCH-UP BOOST', when: (c) => c.rivals.length > 0, text: 'Fallen behind the leader? A rush of air over your car means the catch-up boost is on. It works for you and for your rivals.' },
  { id: 'fair', tag: 'RIVALS', when: (c) => c.rivals.length > 0, text: 'Same engine, same tyres, same upgrades as yours. Two rivals have a touch more, some a touch less. The rest is driving.' },
  { id: 'flames', tag: 'RIVALS', when: (c) => c.rivals.length > 0 && c.nitro, text: 'Blue flames ahead? That rival is spending nitro now. Keep yours for the way out of the next corner.' },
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
  // Weather and what stands in the way
  { id: 'rain', tag: 'RAIN', when: sky('rain', 'storm'), text: 'Wet road: brake a little earlier and be gentle with the gas on the way out. Rivals have to as well.' },
  { id: 'storm', tag: 'THUNDERSTORM', when: sky('storm'), text: 'Lightning shows you the road for a moment. Use it.' },
  { id: 'fog', tag: 'FOG', when: sky('fog'), text: 'In fog you drive by ear and by arrows. If the boards turn yellow and black, there is a real corner behind them.' },
  { id: 'blizzard', tag: 'BLIZZARD', when: sky('blizzard', 'snowfall'), text: 'Snow in the headlights? Look at the poles beside the road: they show where it goes.' },
  { id: 'sandstorm', tag: 'SANDSTORM', when: sky('sandstorm'), text: 'You see about three seconds of road in here. Trust the pace notes for the rest.' },
  { id: 'ice', tag: 'ICE', when: on('ice'), text: 'On ice everything takes longer. Turn in early, wait, and only then add gas.' },
  { id: 'loose', tag: 'LOOSE GRAVEL', when: on('loose'), text: 'Loose stones roll under the tyres. The clean line where everybody drives has the most grip.' },
  { id: 'bridge', tag: 'BRIDGE', when: through('bridge'), text: 'The bridge is narrower than the road. Be straight before you are on it.' },
  { id: 'tunnel', tag: 'TUNNEL', when: through('tunnel'), text: 'Tunnel ahead. Line up early: the walls do not move.' },
  { id: 'wade', tag: 'WATER', when: through('wade'), text: 'Water slows the car like a brake. Go in straight, stay on the gas and hold the wheel still.' },
  { id: 'dust', tag: 'DUST', when: through('dust'), text: 'Somewhere on this stage you drive into a wall of dust. Remember the last arrow you saw.' },
  { id: 'village', tag: 'VILLAGE', when: through('village'), text: 'Village corners are square. Brake for them like for a hairpin and use the whole street.' },
  // The car
  { id: 'fwd', tag: 'FRONT-WHEEL DRIVE', when: (c) => c.drive === 'FWD', text: 'The front wheels pull you out of trouble. Slides stay small, so throw it in early.' },
  { id: 'rwd', tag: 'REAR-WHEEL DRIVE', when: (c) => c.drive === 'RWD', text: 'In a slide your right foot steers: more gas for a bigger angle, less to tuck in.', touch: 'In a slide the gas steers too: more for a bigger angle, less to tuck in.' },
  { id: 'awd', tag: 'ALL-WHEEL DRIVE', when: (c) => c.drive === 'AWD', text: 'All four wheels pull. Your drifts keep the most speed of anyone out there.' },
  { id: '4wd', tag: 'FOUR-WHEEL DRIVE', when: (c) => c.drive === '4WD', text: 'A heavy car turns late and keeps turning, so steer early and let go early. Sand and mud hardly slow it down.' },
  { id: 'sport', tag: 'SPORT HANDLING', when: (c) => !c.easy, text: 'On Sport the wheel is quicker, the tail is looser and nobody helps you steer. Short taps are enough.' },
  // Rivals
  { id: 'roxy', tag: 'ROXY VANCE', when: meets('roxy'), text: 'Hit Roxy and she hits back, next race too. Leave her room and she calms down.' },
  { id: 'silas', tag: 'SILAS WINTER', when: meets('silas'), text: 'Silas hardly makes mistakes, and he is faster when he is angry. Pass him early.' },
  { id: 'wren', tag: 'WREN TULLY', when: meets('wren'), text: 'Lost sight of Wren? He took a side path. Follow him once and you will know it too.' },
  { id: 'juno', tag: 'JUNO CALDER', when: meets('juno'), text: 'Juno hides in your slipstream. Move across before the straight and she has nothing to pull on.' },
  { id: 'greta', tag: 'GRETA MORHOLT', when: meets('greta'), text: 'Greta starts slowly and gets faster all race. Build your gap in the first half.' },
  { id: 'level', tag: 'DIFFICULTY', when: (c) => c.level !== undefined && c.level !== 'hard', text: 'Rivals always drive your own car, a little weaker on Easy and a little stronger on Hard. Upgrades help you both.' },
  { id: 'hard', tag: 'HARD', when: (c) => c.level === 'hard', text: 'They have more power, so do not race them on the straights. Take their slipstream, then pass where they brake.' },
  { id: 'duel', tag: 'DUEL', when: (c) => c.duel, text: 'One against one. No pack to hide in, so a clean run beats a brave one.' },
];

/** On the loading screen of Career races on Hard until it is found: no more than this is said. */
export const SECRET_HINT = 'Somebody in the garage is waiting for a driver who wins every Career race on Hard.';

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
  const about = own.length > 0 && k % 3 !== 2;
  const list = about ? own : common;
  // Which turn of its kind this is; long steps, so tips about one subject do not come in a row, and a step
  // that shares no divisor with the list, so every tip has its turn
  const turn = own.length === 0 ? k : about ? Math.floor(k / 3) * 2 + (k % 3) : Math.floor(k / 3);
  const step = [5, 7, 3, 1].find((q) => list.length % q !== 0 || q === 1) ?? 1;
  return list[(turn * step) % list.length] ?? (TIPS[0] as Tip);
}
