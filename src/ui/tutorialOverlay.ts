// Tutorial prompt + "Skip tutorial" button (top-right). Never blocks driving input: only the skip
// button takes pointer events.
import './screens.css';
import { CONFIG } from '../config';

export class TutorialOverlay {
  private readonly root: HTMLDivElement;
  private readonly prompt: HTMLDivElement;
  private readonly skipBtn: HTMLButtonElement;
  private current = '';

  constructor(parent: HTMLElement, onSkip: () => void) {
    this.root = document.createElement('div');
    this.root.className = 'gd-ui';
    this.prompt = document.createElement('div');
    this.prompt.className = 'gd-panel tut-prompt';
    this.prompt.style.transitionDuration = `${CONFIG.tutorial.fadeS}s`;
    this.skipBtn = document.createElement('button');
    this.skipBtn.className = 'gd-btn alt tut-skip';
    this.skipBtn.textContent = 'SKIP TUTORIAL';
    this.skipBtn.tabIndex = -1; // keyboard driving keys must never activate it
    this.skipBtn.addEventListener('click', (e) => {
      e.preventDefault();
      this.skipBtn.blur();
      onSkip();
    });
    this.root.append(this.prompt, this.skipBtn);
    parent.appendChild(this.root);
  }

  show(text: string): void {
    if (text && text !== this.current) {
      this.prompt.textContent = text;
      this.current = text;
    }
    this.prompt.classList.toggle('on', text !== '');
  }

  hide(): void {
    this.prompt.classList.remove('on');
    this.current = '';
  }

  setSkipVisible(on: boolean): void {
    this.skipBtn.style.display = on ? '' : 'none';
  }

  dispose(): void {
    this.root.remove();
  }
}
