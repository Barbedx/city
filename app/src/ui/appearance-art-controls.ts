import type { PlayerLook } from '../render/avatars/player-look';
import {
  ART_PATTERNS,
  ART_PRINTS,
  ART_SLOTS,
  BLANK_ART,
  type ArtSlot,
  type GarmentArt,
} from '../render/avatars/wardrobe-art';

const ART_LABELS = {
  none: 'Немає',
  '67': '67',
  '404': '404',
  hero67: 'Герой 67',
  comet: 'Комета',
  npc: 'NPC',
  afk: 'AFK',
  gg: 'GG',
  cat: 'Піксельний кіт',
  capy: 'Капібара',
  ramen: 'Рамен',
  stripes: 'Смужки',
  checks: 'Клітинка',
  dots: 'Горошок',
  stars: 'Зірки',
  hearts: 'Серця',
  mm14: 'Український піксель',
  waves: 'Хвилі',
  camo: 'Камуфляж',
  top: 'Верх',
  outer: 'Верхній одяг',
  bottom: 'Низ',
  back: 'На спину',
  bag: 'Сумка',
} as const;

function field(title: string, input: HTMLElement): HTMLElement {
  const label = document.createElement('label');
  label.className = 'bell-appearance__field';
  label.append(title, input);
  return label;
}

function select<T extends keyof typeof ART_LABELS>(
  title: string,
  choices: readonly T[],
  value: T,
  set: (next: T) => void,
): HTMLElement {
  const input = document.createElement('select');
  for (const choice of choices) input.add(new Option(ART_LABELS[choice], choice));
  input.value = value;
  input.addEventListener('change', () => set(input.value as T));
  return field(title, input);
}

export function colorField(title: string, value: string, set: (next: string) => void): HTMLElement {
  const input = document.createElement('input');
  input.type = 'color';
  input.value = value;
  input.addEventListener('change', () => set(input.value));
  return field(title, input);
}

function writing(title: string, value: string, set: (next: string) => void): HTMLElement {
  const input = document.createElement('input');
  input.type = 'text';
  input.maxLength = 60;
  input.value = value;
  input.addEventListener('change', () => set(input.value));
  return field(title, input);
}

export function artControls(
  look: PlayerLook,
  slot: ArtSlot,
  chooseSlot: (next: ArtSlot) => void,
  change: (next: GarmentArt) => void,
): HTMLElement[] {
  const art = look.art?.[slot] ?? BLANK_ART;
  const put = <K extends keyof GarmentArt>(key: K, value: GarmentArt[K]): void =>
    change({ ...art, [key]: value });
  const rows = [
    select('Річ', ART_SLOTS, slot, chooseSlot),
    select('Візерунок', ART_PATTERNS, art.pattern, value => put('pattern', value)),
    colorField('Колір малюнка', art.ink, value => put('ink', value)),
    colorField('Контур і візерунок', art.trim, value => put('trim', value)),
  ];
  if (slot !== 'bottom') {
    rows.push(
      select(slot === 'back' ? 'Принт назовні' : 'Принт спереду', ART_PRINTS, art.front, value =>
        change({ ...art, front: value, frontText: '' }),
      ),
      writing(slot === 'back' ? 'Текст назовні' : 'Текст спереду', art.frontText, value =>
        change({ ...art, frontText: value, front: value ? 'none' : art.front }),
      ),
    );
  }
  if (slot !== 'bottom' && slot !== 'back') {
    rows.push(
      select('Принт ззаду', ART_PRINTS, art.back, value =>
        change({ ...art, back: value, backText: '' }),
      ),
      writing('Текст ззаду', art.backText, value =>
        change({ ...art, backText: value, back: value ? 'none' : art.back }),
      ),
    );
  }
  return rows;
}
