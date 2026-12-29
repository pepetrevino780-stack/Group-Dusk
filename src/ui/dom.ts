// Tiny DOM helpers for the HTML/CSS screens (no framework).

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '', parent?: HTMLElement): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  parent?.appendChild(e);
  return e;
}

export interface ButtonOpts {
  alt?: boolean;
  disabled?: boolean;
  /** Extra class names. */
  cls?: string;
  title?: string;
}

export function button(parent: HTMLElement, label: string, onClick: () => void, o: ButtonOpts = {}): HTMLButtonElement {
  const b = h('button', `gd-btn${o.alt ? ' alt' : ''}${o.cls ? ' ' + o.cls : ''}`, label, parent);
  b.type = 'button';
  if (o.disabled) b.disabled = true;
  if (o.title) b.title = o.title;
  b.addEventListener('click', () => {
    if (!b.disabled) onClick();
  });
  return b;
}

/**
 * Runs when keys or a gamepad walk onto `b`, not when it is pressed: what a press changes on the page has to wait for
 * the click, or the list moves away under the finger.
 */
export function onWalk(b: HTMLElement, run: () => void): void {
  let pressed = -1e9;
  const down = (): void => void (pressed = performance.now());
  b.addEventListener('pointerdown', down);
  b.addEventListener('pointerup', down); // touch: the focus comes after the finger has left
  b.addEventListener('focus', () => {
    if (performance.now() - pressed > 600) run();
  });
}

export function clear(e: HTMLElement): void {
  while (e.firstChild) e.removeChild(e.firstChild);
}
