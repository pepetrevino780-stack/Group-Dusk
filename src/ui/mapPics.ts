// Pictures of the maps for their cards, taken in the game itself. Loaded only when a card shows them.
const FILES = import.meta.glob<string>('../assets/maps/*.webp', { eager: true, query: '?url', import: 'default' });

const URLS = new Map(Object.entries(FILES).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -5), url]));

export const mapPic = (id: string): string | undefined => URLS.get(id);

/** Picture on top of a card (or behind it). Without a file: an empty frame in the land's colours. */
export function mapImage(parent: HTMLElement, id: string, name: string): HTMLElement {
  const box = document.createElement('span');
  box.className = 'mpic';
  const url = mapPic(id);
  if (url) {
    const i = document.createElement('img');
    i.src = url;
    i.alt = name;
    i.loading = 'lazy';
    i.decoding = 'async';
    i.width = 480;
    i.height = 270;
    box.appendChild(i);
  }
  parent.appendChild(box);
  return box;
}
