// Who orders a ride or a dinner, and what is said on the way. Invented people; lines for players of 14+.
import type { PeopleCategory } from '../render/avatars/people-variants';

export interface Client {
  name: string;
  /** Which body: the category and the number within it. */
  look: readonly [PeopleCategory, number];
  /** What a courier brings them: an id of `FOODS`. */
  food?: string;
  /** Getting in; for food, the note on the order. */
  hello: string;
  /** After a hard blow. */
  ouch: string;
  /** Paying with most of the tip left, and with little. */
  happy: string;
  sour: string;
}

export const RIDERS: readonly Client[] = [
  {
    name: 'Бабуся Галя',
    look: ['oldWoman', 0],
    hello: 'Дитино, не жени: у сумці три десятки яєць.',
    ouch: 'Ой! Уже два десятки.',
    happy: 'Довіз, як кришталь! Тримай на пиріжки.',
    sour: 'Буде тобі омлет, а не чайові.',
  },
  {
    name: 'Студент Тарас',
    look: ['man', 0],
    hello: 'Можна швидше? Пара почалася вчора.',
    ouch: 'О, я аж конспект згадав!',
    happy: 'Встигли! Ну, майже.',
    sour: 'На тих ямах я забув усе, що вчив.',
  },
  {
    name: 'Пан Орест',
    look: ['oldMan', 0],
    hello: 'Я сам сорок років за кермом, тому мовчу. Дзеркало поправ.',
    ouch: 'Цю яму я ще молодою пам’ятаю.',
    happy: 'Їдеш, як я. Майже.',
    sour: 'Я б об’їхав.',
  },
  {
    name: 'Кума Люда',
    look: ['woman', 1],
    hello: 'Рушай, а я все розкажу. Тільки це між нами!',
    ouch: 'Ой, збилась! Починаю спочатку.',
    happy: 'Уже приїхали? Я ж іще не договорила!',
    sour: 'Про цю поїздку теж усім розкажу.',
  },
  {
    name: 'Рибалка Степан',
    look: ['man', 3],
    hello: 'Обережно, у відрі короп. Він нервовий.',
    ouch: 'Короп вистрибнув! Спіймав.',
    happy: 'Короп каже: п’ять зірок.',
    sour: 'Короп просився вийти ще на першій ямі.',
  },
  {
    name: 'Тренерка Віка',
    look: ['woman', 3],
    hello: 'Їдьмо! Сидіти не вмію, але спробую.',
    ouch: 'О, присідання! Ще дев’ять.',
    happy: 'Гарний темп!',
    sour: 'Прес сьогодні можна вже не качати.',
  },
  {
    name: 'Музикант Юрко',
    look: ['man', 5],
    hello: 'Це контрабас. Ні, він без квитка.',
    ouch: 'Це був соль-бемоль.',
    happy: 'Доїхали в ритмі!',
    sour: 'Був контрабас, стала скрипка.',
  },
  {
    name: 'Пані Ніна',
    look: ['oldWoman', 1],
    hello: 'Фікус їде спереду, а я вже біля нього.',
    ouch: 'Тримайся, Фікусе!',
    happy: 'Фікус навіть новий листок пустив.',
    sour: 'Він був із листям, коли ми сідали.',
  },
];

export const EATERS: readonly Client[] = [
  {
    name: 'Дядько Василь',
    look: ['man', 1],
    food: 'borscht',
    hello: 'Примітка: «Борщ везти, як немовля».',
    ouch: 'Борщ вийшов подивитися, що там за яма.',
    happy: 'Гарячий, і сметана на місці! Золоті руки.',
    sour: 'А борщ де? А, на килимку.',
  },
  {
    name: 'Пані Рая',
    look: ['oldWoman', 2],
    food: 'borscht',
    hello: 'Примітка: «Мій смачніший, але втомилась».',
    ouch: 'Буряк змінив берег.',
    happy: 'Ну, майже як мій. Візьми на бензин.',
    sour: 'Ложку не треба, дайте ганчірку.',
  },
  {
    name: 'Програміст Денис',
    look: ['man', 4],
    food: 'borscht',
    hello: 'Примітка: «Не дзвоніть, я на нараді вже третій день».',
    ouch: 'Борщ оновився до версії «без бульйону».',
    happy: 'Борщ без багів. П’ять зірок!',
    sour: 'Половина борщу загубилась у дорозі.',
  },
  {
    name: 'Наречена Соломія',
    look: ['woman', 0],
    food: 'varenyky',
    hello: 'Примітка: «Гості вже сидять. Рятуйте!»',
    ouch: 'Вареники злиплися. Обіймаються.',
    happy: 'Весілля врятовано!',
    sour: 'Скажу гостям, що це один великий вареник.',
  },
  {
    name: 'Сторож Микола',
    look: ['oldMan', 1],
    food: 'porridge',
    hello: 'Примітка: «Каша для кота. Кіт суворий».',
    ouch: 'Каша тепер скрізь рівним шаром.',
    happy: 'Кіт кивнув. Це найвища оцінка.',
    sour: 'Кіт сказав, що запам’ятав номер машини.',
  },
];
