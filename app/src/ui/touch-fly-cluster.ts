// The fly-mode cluster: a row under the right thumb's resting spot. The left thumb keeps the floating stick and the right thumb
// swipes the canvas to look; these held buttons are the extra fingers.
import type { TouchAction } from './touch-actions';
import { createTouchButton, paintHoldButton } from './touch-buttons';
import { bindHold, type HoldBinding } from './touch-hold';

export interface TouchFlyCluster {
  readonly element: HTMLDivElement;
  /** End every held fly button (mode switch, pad hidden, dispose). */
  endHolds(): void;
  dispose(): void;
}

export interface TouchFlyClusterOptions {
  onFlyUp?(down: boolean): void;
  onFlyDown?(down: boolean): void;
  onFlyBoost?(down: boolean): void;
}

export function createTouchFlyCluster(options: TouchFlyClusterOptions): TouchFlyCluster {
  const element = document.createElement('div');
  element.className = 'bell-touch-fly';
  element.style.display = 'none';

  const bindings: HoldBinding[] = [];
  const flyHoldButton = (
    label: TouchAction,
    onChange: ((down: boolean) => void) | undefined,
  ): HTMLButtonElement | null => {
    if (!onChange) return null;
    const el = createTouchButton(label);
    bindings.push(bindHold(el, onChange, down => paintHoldButton(el, down)));
    return el;
  };
  for (const flyButton of [
    flyHoldButton('up', options.onFlyUp),
    flyHoldButton('down', options.onFlyDown),
    flyHoldButton('boost', options.onFlyBoost),
  ])
    if (flyButton) element.append(flyButton);

  return {
    element,
    endHolds() {
      for (const binding of bindings) binding.end();
    },
    dispose() {
      for (const binding of bindings) binding.dispose();
      element.remove();
    },
  };
}
