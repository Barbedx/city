// The shared round pad button: 56 px target, dark fill that reads over any sky (no live
// backdrop blur — expensive on weak phone GPUs and invisible at this opacity), long-press
// callout/highlight suppressed.

import './touch-buttons.css';
import { setTouchAction, type TouchAction } from './touch-actions';

export function createTouchButton(label: TouchAction, action?: () => void): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'bell-touch-button';
  setTouchAction(el, label);
  if (action) el.onclick = action;
  else el.setAttribute('aria-pressed', 'false');
  return el;
}

export function showTouchButton(el: HTMLButtonElement, visible: boolean): void {
  el.hidden = !visible;
}

/** Held-state paint shared by every hold button: pressed attribute plus a bright edge. */
export function paintHoldButton(el: HTMLButtonElement, down: boolean): void {
  el.setAttribute('aria-pressed', String(down));
}
