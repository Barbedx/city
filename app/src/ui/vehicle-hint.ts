import type { TouchControls } from './touch-controls';

// Walking and riding choose a prompt every frame. Leave the live HUD and
// the touch layout alone when neither the target nor its action changed.
export function vehicleHint(
  hint: HTMLElement,
  controls: Pick<TouchControls, 'setCanEnter'>,
  text: string | null,
  canEnter = !!text,
) {
  if (text && hint.textContent !== text) hint.textContent = text;
  const display = text ? '' : 'none';
  if (hint.style.display !== display) hint.style.display = display;
  controls.setCanEnter(canEnter);
}
