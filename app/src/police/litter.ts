// What lies in the yard of the station and which bin it belongs in, and what the officer asks on
// the way. The rules follow nowaste.com.ua (paper, glass), cukr.city (what Sumy does not take:
// greasy or coated paper, receipts) and ukrinform.ua (organic, hazardous). Pure.

export const BINS = [
  { id: 'paper', name: 'Папір', icon: '📄', colour: '#2f6fd0' },
  { id: 'plastic', name: 'Пластик', icon: '🧴', colour: '#e8b90c' },
  { id: 'glass', name: 'Скло', icon: '🥛', colour: '#2c9a4b' },
  { id: 'organic', name: 'Органіка', icon: '🌱', colour: '#8a5a2b' },
  { id: 'hazard', name: 'Небезпечне', icon: '⚠️', colour: '#cf3527' },
  { id: 'rest', name: 'Решта', icon: '🗑️', colour: '#6d747c' },
] as const;
export type BinId = (typeof BINS)[number]['id'];

export interface Thing {
  name: string;
  icon: string;
  bin: BinId;
  /** Why it belongs there; the answer to a mistake. */
  why: string;
}

export const THINGS = {
  schedule: {
    name: 'Старий розклад автобуса на Чернеччину',
    icon: '🚌',
    bin: 'paper',
    why: 'Чистий сухий папір стане новим папером. Може, навіть новим розкладом.',
  },
  bottle: {
    name: 'Пляшка з-під води',
    icon: '💧',
    bin: 'plastic',
    why: 'Пластикова пляшка: зім’яти, і в пластик.',
  },
  battery: {
    name: 'Батарейка з пульта',
    icon: '🔋',
    bin: 'hazard',
    why: 'У батарейці отруйні речовини. Її збирають окремо, хоч яка вона маленька.',
  },
  apple: {
    name: 'Огризок яблука',
    icon: '🍎',
    bin: 'organic',
    why: 'Огризок перегниє на добриво для нової яблуні.',
  },
  pizza: {
    name: 'Коробка від піци, вся в жирі',
    icon: '🍕',
    bin: 'rest',
    why: 'Картон, але жирний! Жирний папір не переробляють. Піца перемогла.',
  },
  jar: {
    name: 'Банка з-під огірків',
    icon: '🥒',
    bin: 'glass',
    why: 'Скляну банку переплавлять на нову. Але бабуся сказала б: «Поверни!»',
  },
  receipt: {
    name: 'Чек із кіоску «Кава»',
    icon: '🧾',
    bin: 'rest',
    why: 'Чек лише прикидається папером: це термопапір, у макулатуру його не беруть.',
  },
  sack: {
    name: 'Пакет-утікач',
    icon: '🛍️',
    bin: 'plastic',
    why: 'Поліетилен — теж пластик. Навіть коли вміє літати.',
  },
  mirror: {
    name: 'Розбите дзеркало',
    icon: '🪞',
    bin: 'rest',
    why: 'Дзеркало — не склотара: на ньому блискучий шар. А сім років невдач не сортують.',
  },
  exam: {
    name: 'Контрольна з математики. Двійка',
    icon: '📝',
    bin: 'paper',
    why: 'Папір є папір. Переробити можна навіть двійку!',
  },
  beet: {
    name: 'Буряк, що втік від кур’єра «Гоп-Борщ»',
    icon: '🍠',
    bin: 'organic',
    why: 'Овочі — це органіка. Борщ сьогодні буде без буряка.',
  },
  cup: {
    name: 'Стаканчик з-під кави',
    icon: '☕',
    bin: 'rest',
    why: 'Він паперовий лише зовні, а всередині плівка. У макулатуру не беруть.',
  },
  thermometer: {
    name: 'Старий ртутний градусник',
    icon: '🌡️',
    bin: 'hazard',
    why: 'Усередині ртуть, вона отруйна. Тільки до небезпечного!',
  },
  lemonade: {
    name: 'Скляна пляшка з-під ситра',
    icon: '🍾',
    bin: 'glass',
    why: 'Пляшка — це склотара, її переплавлять на нову.',
  },
  plate: {
    name: 'Розбита тарілка',
    icon: '🍽️',
    bin: 'rest',
    why: 'Кераміка — не скло, разом їх не переплавиш. Але на щастя!',
  },
  peel: {
    name: 'Шкірка від банана',
    icon: '🍌',
    bin: 'organic',
    why: 'Шкірка перегниє. І ніхто на ній не послизнеться, навіть патрульний.',
  },
} as const satisfies Record<string, Thing>;
export type Litter = keyof typeof THINGS;

export interface Question {
  ask: string;
  answers: readonly { icon: string; name: string }[];
  /** Which one is right. */
  right: number;
  fact: string;
}
/** Asked among the boulders; the name of the town as in uk.wikipedia.org. */
export const STONE_QUESTIONS: readonly Question[] = [
  {
    ask: 'Що, за однією з версій, означає «Охтирка»?',
    answers: [
      { icon: '😮', name: 'Ох, тирса!' },
      { icon: '🪨', name: 'Білий камінь' },
      { icon: '🥱', name: 'Ох, тихо' },
    ],
    right: 1,
    fact: 'Є версія, що «ак-тир» — це «білий камінь». Ти зараз довбаєш назву міста!',
  },
  {
    ask: 'На що піде цей щебінь?',
    answers: [
      { icon: '🍲', name: 'У борщ' },
      { icon: '🛣️', name: 'Під дорогу' },
      { icon: '💍', name: 'На каблучку' },
    ],
    right: 1,
    fact: 'Щебінь кладуть під дорогу. Ями вже хвилюються!',
  },
];
/** Asked by the way after a bag; towns and routes as in the game, oil as in uk.wikipedia.org. */
export const QUESTIONS: readonly Question[] = [
  {
    ask: 'Що качає качалка під Охтиркою?',
    answers: [
      { icon: '💪', name: 'М’язи' },
      { icon: '🛢️', name: 'Нафту' },
      { icon: '🍲', name: 'Борщ' },
    ],
    right: 1,
    fact: 'Нафту! Її тут знайшли ще в 1957 році. А м’язи — то інша качалка.',
  },
  {
    ask: 'Яка річка тече повз Охтирку?',
    answers: [
      { icon: '🌊', name: 'Ворскла' },
      { icon: '🚢', name: 'Дунай' },
      { icon: '💧', name: 'Калюжа' },
    ],
    right: 0,
    fact: 'Ворскла! Калюжа теж старалась, але до річки не доросла.',
  },
  {
    ask: 'Гетьманський парк біля Охтирки — це…',
    answers: [
      { icon: '🎠', name: 'Гойдалки' },
      { icon: '🐴', name: 'Парковка гетьмана' },
      { icon: '🌳', name: 'Природний парк' },
    ],
    right: 2,
    fact: 'Національний природний парк у долині Ворскли. Сміття там теж не кидають!',
  },
  {
    ask: 'Куди їде автобус 102?',
    answers: [
      { icon: '🌲', name: 'У Чернеччину' },
      { icon: '🗼', name: 'У Париж' },
      { icon: '🤷', name: 'Водій ще думає' },
    ],
    right: 0,
    fact: 'У Чернеччину! До Парижа — з пересадкою.',
  },
];
