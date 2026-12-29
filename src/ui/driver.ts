// The driver page: your name, your face, your suit. Everything is free and saved at once.
import './driver.css';
import type { App } from '../game/app';
import { BUILDS, CUTS, EXTRAS, EYES, EYE_NAMES, HAIRS, HAIR_NAMES, HEADS, SKINS, SUITS, SUIT_NAMES, cleanName, playerLook, randomDriver, randomName, type Driver } from '../people/player';
import type { FigureLook } from '../people/identity';
import { driverPortrait } from '../people/portraits';
import { button, h } from './dom';
import { DriverScene } from './driverScene';
import { page } from './menus';
import type { Screen } from './router';

const HEAD_LABEL: Readonly<Record<Driver['head'], string>> = { helmet: 'HELMET', short: 'SHORT', long: 'PONYTAIL', loose: 'LONG', bun: 'BUN', curls: 'CURLS', buzz: 'BUZZ CUT', beard: 'BEARD', cap: 'CAP' };
const EXTRA_LABEL: Readonly<Record<Driver['extra'], string>> = { none: 'NONE', glasses: 'GLASSES', shades: 'SHADES', headphones: 'HEADPHONES' };
const CUT_LABEL: Readonly<Record<Driver['cut'], string>> = { arrow: 'ARROW', bands: 'BANDS', yoke: 'SHOULDERS', centre: 'STRIPE', split: 'HALF', sash: 'SIDES' };
const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

export function driverPage(app: App): Screen {
  let scene: DriverScene | null = null;
  const off: Array<() => void> = [];
  return {
    id: 'driver',
    enter(root) {
      const s = app.save.data;
      const car = app.setupFor(s.selectedCar);
      const d = s.driver;
      if (!s.hints.includes('driver')) s.hints.push('driver');
      let tab: 'face' | 'suit' = 'face';
      const lookOf = (x: Driver): FigureLook => playerLook(x, { primary: car.look.primary, secondary: car.look.secondary, number: car.look.raceNumber });

      const panel = page(root, app, 'YOUR DRIVER', () => this.back());
      panel.classList.add('side', 'driver');
      const view = new DriverScene(app.settings.reduceMotion);
      scene = view;
      view.setLook(lookOf(d));

      // Name
      h('h3', '', 'NAME', panel);
      const line = h('div', 'gd-row name-row', '', panel);
      const box = h('input', 'name-box', '', line);
      box.type = 'text';
      box.autocomplete = 'off';
      box.spellcheck = false;
      box.placeholder = 'YOUR NAME';
      box.value = d.name;
      box.enterKeyHint = 'done';
      box.setAttribute('aria-label', 'Your name, up to 12 letters');
      const plate = h('div', 'drv-plate', '', root);
      const sign = h('div', '', '', plate);
      const plateName = h('b', '', '', sign);
      h('span', '', `${app.carName(s.selectedCar).toUpperCase()} · No. ${car.look.raceNumber}`, sign);
      const named = (): void => {
        plateName.textContent = d.name.toUpperCase() || 'YOUR DRIVER';
      };
      const setName = (v: string): void => {
        d.name = cleanName(v);
        app.save.save();
        named();
      };
      box.addEventListener('input', (e) => {
        if (e instanceof InputEvent && e.isComposing) return;
        const v = cleanName(box.value, true);
        if (v !== box.value) box.value = v;
        setName(v);
      });
      box.addEventListener('compositionend', () => {
        box.value = cleanName(box.value, true);
        setName(box.value);
      });
      box.addEventListener('blur', () => {
        setName(box.value);
        box.value = d.name;
      });
      box.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing) box.blur();
        // The menu uses W A S D, P and the arrows: the keys for typing stay here
        if (e.key !== 'Escape' && e.key !== 'ArrowUp' && e.key !== 'ArrowDown') e.stopPropagation();
      });
      const dice = button(line, 'RANDOM', () => {
        box.value = randomName(d.name, Math.random);
        setName(box.value);
      }, { alt: true, cls: 'opt', title: 'A random name' });
      dice.setAttribute('aria-label', 'Random name');
      named();

      const tabs = h('div', 'gd-row tabs', '', panel);
      const body = h('div', 'tab-body', '', panel);
      const controls = (): HTMLElement[] => Array.from(body.querySelectorAll<HTMLElement>('button'));
      const change = (patch: Partial<Driver>): void => {
        Object.assign(d, patch);
        app.save.save();
        view.setLook(lookOf(d));
        // Built again, with the focus where it was
        const at = controls().indexOf(document.activeElement as HTMLElement);
        draw();
        if (at >= 0) controls()[at]?.focus({ preventScroll: true });
      };
      const row = (title: string, cls: string): HTMLElement => {
        h('h3', '', title, body);
        return h('div', cls, '', body);
      };
      const option = (to: HTMLElement, label: string, on: boolean, patch: Partial<Driver>): void => {
        button(to, label, () => change(patch), { alt: !on, cls: `opt${on ? ' sel' : ''}` }).setAttribute('aria-pressed', String(on));
      };
      const swatch = (to: HTMLElement, name: string, color: number, on: boolean, patch: Partial<Driver>): void => {
        const b = button(to, '', () => change(patch), { alt: !on, cls: `swatch${on ? ' sel' : ''}`, title: name });
        b.style.setProperty('--sw', hex(color));
        b.setAttribute('aria-label', name);
        b.setAttribute('aria-pressed', String(on));
      };

      const face = (): void => {
        const heads = row('HEAD', 'heads');
        for (const k of HEADS) {
          const on = d.head === k;
          const b = button(heads, '', () => change({ head: k }), { alt: !on, cls: `headt${on ? ' sel' : ''}` });
          b.setAttribute('aria-pressed', String(on));
          h('div', 'face', '', b).innerHTML = driverPortrait(lookOf({ ...d, head: k }));
          h('span', '', HEAD_LABEL[k], b);
        }
        const skin = row('SKIN', 'gd-row wrap swatches');
        SKINS.forEach((c, i) => swatch(skin, `Skin ${i + 1}`, c, d.skin === i, { skin: i }));
        if (d.head !== 'helmet') {
          const hair = row(d.head === 'beard' ? 'HAIR AND BEARD' : 'HAIR COLOUR', 'gd-row wrap swatches');
          HAIRS.forEach(([c], i) => swatch(hair, HAIR_NAMES[i] ?? '', c, d.hair === i, { hair: i }));
        }
        const eyes = row('EYES', 'gd-row wrap swatches');
        EYES.forEach((c, i) => swatch(eyes, EYE_NAMES[i] ?? '', c, d.eyes === i, { eyes: i }));
        if (d.head !== 'helmet') {
          const ex = row('EXTRAS', 'gd-row wrap');
          for (const k of EXTRAS) option(ex, EXTRA_LABEL[k], d.extra === k, { extra: k });
        }
      };
      const suit = (): void => {
        const cuts = row('SUIT', 'gd-row wrap');
        for (const k of CUTS) option(cuts, CUT_LABEL[k], d.cut === k, { cut: k });
        for (const [title, key] of [['MAIN COLOUR', 'main'], ['SECOND COLOUR', 'second']] as const) {
          const r = row(title, 'gd-row wrap swatches');
          option(r, "MY CAR'S", d[key] < 0, { [key]: -1 });
          SUITS.forEach((c, i) => swatch(r, SUIT_NAMES[i] ?? '', c, d[key] === i, { [key]: i }));
        }
        const build = row('BUILD', 'gd-row wrap');
        for (const k of BUILDS) option(build, k.toUpperCase(), d.build === k, { build: k });
      };
      const draw = (): void => {
        tabs.replaceChildren();
        for (const [id, label] of [['face', 'FACE'], ['suit', 'SUIT']] as const) {
          button(tabs, label, () => {
            if (tab === id) return;
            tab = id;
            view.view = id;
            draw();
            panel.scrollTop = 0;
            tabs.querySelector<HTMLElement>('.sel')?.focus({ preventScroll: true });
          }, { alt: tab !== id, cls: `tab${tab === id ? ' sel' : ''}` });
        }
        body.replaceChildren();
        if (tab === 'face') face();
        else suit();
      };
      draw();
      (body.querySelector<HTMLElement>('.sel') ?? body.querySelector('button'))?.setAttribute('data-autofocus', '');

      const more = h('div', 'drv-foot', '', root);
      button(more, 'SURPRISE ME', () => change(randomDriver(d, Math.random)), { alt: true, cls: 'surprise' });
      button(more, 'DONE', () => this.back(), { cls: 'done' });
      h('div', 'spin-hint', 'DRAG TO TURN', root);

      // The driver stands in the room the panel leaves
      const measure = (): void => {
        const [W, H] = [window.innerWidth, window.innerHeight];
        const p = panel.getBoundingClientRect();
        const bar = root.querySelector('.gd-topbar')?.getBoundingClientRect().bottom ?? 0;
        const wide = p.width < W * 0.8;
        const low = plate.getBoundingClientRect().top;
        view.area = { left: wide ? p.right / W : 0, right: 1, top: (wide ? Math.min(bar, H * 0.1) : p.bottom) / H, bottom: Math.max(0.3, low / H) };
      };
      app.showMenuScene({
        update: (dt, aspect) => {
          measure();
          view.update(dt, aspect);
        },
        render: (r) => view.render(r),
      });
      const listen = <K extends 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel'>(t: K, f: (e: PointerEvent) => void): void => {
        window.addEventListener(t, f);
        off.push(() => window.removeEventListener(t, f));
      };
      listen('pointerdown', (e) => {
        if (e.target instanceof Element && e.target.closest('.gd-panel, button, input, .wallet')) return;
        if (document.activeElement === box) box.blur();
        view.down(e);
      });
      listen('pointermove', (e) => view.move(e));
      listen('pointerup', (e) => view.up(e));
      listen('pointercancel', (e) => view.up(e));
    },
    exit() {
      for (const f of off.splice(0)) f();
      app.save.saveNow();
      app.showMenuScene(null);
      scene?.dispose();
      scene = null;
    },
    back() {
      app.showMain();
    },
  };
}
