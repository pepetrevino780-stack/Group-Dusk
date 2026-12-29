// A dusk sky over the picture behind the menus while another map is built for it. The menu itself lies above it.
import { h } from '../ui/dom';

let el: HTMLElement | null = null;

export function curtain(on: boolean): void {
  if (!el) {
    if (!on) return;
    el = h('div', 'home-curtain');
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
    void el.offsetWidth; // so that the first one fades too
  }
  el.classList.toggle('on', on);
}
