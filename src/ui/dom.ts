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

/** Medal glyph: shape + label, never colour alone (section 25). */
export function medalIcon(parent: HTMLElement, medal: string, small = true): HTMLElement {
  const m = h('span', `medal medal-${medal}${small ? ' small' : ''}`, '', parent);
  h('i', '', '', m);
  return m;
}

export function clear(e: HTMLElement): void {
  while (e.firstChild) e.removeChild(e.firstChild);
}
