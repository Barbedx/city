// Capital letters of a signwriter as strokes on a field 4 wide and 6 high: only those in use.
type Stroke = readonly (readonly [x: number, y: number])[];

const GLYPHS: Readonly<Record<string, string>> = {
  А: '00 26 40|12 32',
  Б: '36 06 00 30 41 42 33 03',
  В: '00 06 26 35 34 23 03|23 32 31 20 00',
  Г: '00 06 36',
  Д: '0- 00 40 4-|10 26 30',
  Е: '36 06 00 30|03 23',
  Є: '45 36 16 05 01 10 30 41|03 23',
  З: '05 16 26 35 34 23 13|23 32 31 20 10 01',
  И: '06 00 46 40',
  Й: '05 00 45 40|16 26',
  І: '10 16',
  К: '00 06|46 03 40',
  Л: '00 26 40',
  М: '00 06 22 46 40',
  Н: '00 06|40 46|03 43',
  О: '01 05 16 36 45 41 30 10 01',
  П: '00 06 46 40',
  Р: '00 06 36 45 44 33 03',
  С: '45 36 16 05 01 10 30 41',
  Т: '20 26|06 46',
  У: '06 23|46 23 00',
  Ф: '20 26|15 04 03 12 32 43 44 35 15',
  Х: '00 46|06 40',
  Ч: '06 04 13 43|46 40',
  Ь: '06 00 30 41 42 33 03',
  Ю: '00 06|03 13|11 15 26 36 45 41 30 20 11',
  Я: '40 46 16 05 04 13 43|23 00',
  ':': '11 12|14 15',
  ',': '11 0-',
};
const NARROW = 2.6;
const WIDE = 5.5;
const SPACE = 3;

const at = (pair: string): [number, number] => [Number(pair[0]), pair[1] === '-' ? -1 : +pair[1]!];
const advance = (letter: string): number =>
  letter === ' ' ? SPACE : 'І:,'.includes(letter) ? NARROW : WIDE;

/** Strokes of a line of text, its middle at 0, letters `height` high from the base line up. */
export function strokesOf(text: string, height: number): Stroke[] {
  const unit = height / 6;
  const width = [...text].reduce((sum, letter) => sum + advance(letter), 0) - (WIDE - 4);
  const out: Stroke[] = [];
  let left = -width / 2;
  for (const letter of text) {
    if (letter !== ' ') {
      const glyph = GLYPHS[letter];
      if (!glyph) throw new Error(`No letter «${letter}»`);
      for (const stroke of glyph.split('|'))
        out.push(
          stroke.split(' ').map(pair => {
            const [x, y] = at(pair);
            return [(left + x) * unit, y * unit] as const;
          }),
        );
    }
    left += advance(letter);
  }
  return out;
}
