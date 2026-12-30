// Данные игры: команды, роли, игроки и их характеристики.
// Ролевая модель и правила соответствуют фильмам о Гарри Поттере
// (Философский камень, Тайная комната и др.).

export const FIELD = {
  halfLength: 105,      // ворота на x = ±105
  halfWidth: 55,        // ширина поля по z
  boundsX: 140,         // границы арены (за пределами — фол / вынос мяча)
  boundsZ: 72,
  maxAltitude: 42,
  minAltitude: 0.8,
};

// Три обруча каждых ворот: [высота, сдвиг по z]
export const HOOP_LAYOUT = [
  { y: 18, z: 0 },
  { y: 9, z: -9 },
  { y: 9, z: 9 },
];
export const HOOP_RADIUS = 3.6;

export const SCORING = {
  quaffle: 10,   // квоффл через обруч
  snitch: 150,   // золотой снитч — матч заканчивается
};

export const TEAMS = {
  gryffindor: {
    id: 'gryffindor',
    name: 'Гриффиндор',
    primary: 0x7f0909,
    secondary: 0xd3a625,
    dir: 1,            // атакует в сторону +x
    goalX: -FIELD.halfLength, // какие ворота защищает
    skin: 0xf1c7a0,
  },
  slytherin: {
    id: 'slytherin',
    name: 'Слизерин',
    primary: 0x1a472a,
    secondary: 0xaaaaaa,
    dir: -1,
    goalX: FIELD.halfLength,
    skin: 0xe8b98f,
  },
};

// Роли из фильма
export const ROLES = {
  seeker: {
    name: 'Ловец',
    short: 'Ловец',
    desc: 'Ловит Золотой снитч. Поимка снитча приносит 150 очков и завершает матч.',
  },
  keeper: {
    name: 'Вратарь',
    short: 'Вратарь',
    desc: 'Защищает три обруча своих ворот от квоффла. Ловит броски соперника.',
  },
  chaser: {
    name: 'Охотник',
    short: 'Охотник',
    desc: 'Передаёт квоффл и забрасывает его в обручи соперника. Каждый бросок — 10 очков.',
  },
  beater: {
    name: 'Загонщик',
    short: 'Загонщик',
    desc: 'Отбивает бладжеры в игроков соперника, защищая своих.',
  },
  commentator: {
    name: 'Комментатор',
    short: 'Комментатор',
    desc: 'Ли Джордан комментирует матч. Его реплики появляются на экране.',
  },
  referee: {
    name: 'Судья',
    short: 'Судья',
    desc: 'Мадам Хуч: выпускает мячи свистком, назначает фолы и следит за выходом за пределы поля.',
  },
};

// Команда из 7 игроков: 1 ловец, 1 вратарь, 3 охотника, 2 загонщика.
// Стартовые характеристики: speed (скорость), agility (манёвренность),
// power (сила удара), aim (точность), catch (ловкость / поимка).
export const ROSTERS = {
  gryffindor: [
    {
      id: 'wood', name: 'Оливер Вуд', role: 'keeper', captain: true,
      stats: { speed: 6, agility: 7, power: 4, aim: 6, catch: 9 },
      hair: 0x5a3a1e, broom: 'Чистомёт',
      desc: 'Капитан и вратарь. Одержим кубком по квиддичу и верит в свою команду.',
    },
    {
      id: 'potter', name: 'Гарри Поттер', role: 'seeker',
      stats: { speed: 9, agility: 10, power: 3, aim: 5, catch: 9 },
      hair: 0x1b1b1b, broom: 'Нимбус 2000',
      desc: 'Ловец. Самый юный ловец за сто лет. Видит снитч первым и летает на «Нимбусе».',
    },
    {
      id: 'fred', name: 'Фред Уизли', role: 'beater',
      stats: { speed: 7, agility: 7, power: 9, aim: 8, catch: 5 },
      hair: 0xc1440e, broom: 'Чистомёт',
      desc: 'Загонщик-близнец. Бладжеры слушаются его лучше всех.',
    },
    {
      id: 'george', name: 'Джордж Уизли', role: 'beater',
      stats: { speed: 7, agility: 7, power: 9, aim: 7, catch: 5 },
      hair: 0xc1440e, broom: 'Чистомёт',
      desc: 'Загонщик-близнец Фреда. Любит розыгрыши и точные удары.',
    },
    {
      id: 'angelina', name: 'Анджелина Джонсон', role: 'chaser',
      stats: { speed: 8, agility: 8, power: 5, aim: 8, catch: 7 },
      hair: 0x161616, broom: 'Чистомёт',
      desc: 'Быстрая охотница с отличным броском и отличным чутьём на свободное место.',
    },
    {
      id: 'alicia', name: 'Алисия Спиннет', role: 'chaser',
      stats: { speed: 7, agility: 7, power: 5, aim: 7, catch: 7 },
      hair: 0x8a5a2b, broom: 'Чистомёт',
      desc: 'Надёжная охотница, отлично принимает передачи.',
    },
    {
      id: 'katie', name: 'Кэти Белл', role: 'chaser',
      stats: { speed: 7, agility: 6, power: 5, aim: 8, catch: 6 },
      hair: 0x6b3e1f, broom: 'Чистомёт',
      desc: 'Точная охотница, любит бросать с дальней дистанции.',
    },
  ],
  slytherin: [
    {
      id: 'malfoy', name: 'Драко Малфой', role: 'seeker',
      stats: { speed: 8, agility: 8, power: 3, aim: 5, catch: 8 },
      hair: 0xe9e1b5, broom: 'Нимбус 2001',
      desc: 'Ловец Слизерина. Быстр, самоуверен и очень хочет обыграть Гарри.',
    },
    {
      id: 'sl_keeper', name: 'Ричард Ворд', role: 'keeper', captain: true,
      stats: { speed: 6, agility: 6, power: 4, aim: 6, catch: 8 },
      hair: 0x2b2b2b, broom: 'Чистомёт',
      desc: 'Капитан и вратарь Слизерина. Строгий, но надёжный.',
    },
    {
      id: 'sl_beater1', name: 'Эдмунд Блэк', role: 'beater',
      stats: { speed: 7, agility: 6, power: 8, aim: 7, catch: 5 },
      hair: 0x3a2a1a, broom: 'Чистомёт',
      desc: 'Мощный загонщик Слизерина.',
    },
    {
      id: 'sl_beater2', name: 'Оскар Фланиган', role: 'beater',
      stats: { speed: 7, agility: 6, power: 8, aim: 6, catch: 5 },
      hair: 0x6b5a3a, broom: 'Чистомёт',
      desc: 'Второй загонщик, любит тяжёлые удары.',
    },
    {
      id: 'sl_chaser1', name: 'Томас Грейвс', role: 'chaser',
      stats: { speed: 7, agility: 7, power: 5, aim: 7, catch: 6 },
      hair: 0x222222, broom: 'Чистомёт',
      desc: 'Охотник, быстро проводит мяч.',
    },
    {
      id: 'sl_chaser2', name: 'Уильям Крейн', role: 'chaser',
      stats: { speed: 7, agility: 7, power: 5, aim: 6, catch: 6 },
      hair: 0x4a3420, broom: 'Чистомёт',
      desc: 'Охотник, сильный в командных комбинациях.',
    },
    {
      id: 'sl_chaser3', name: 'Дэвид Рейвен', role: 'chaser',
      stats: { speed: 6, agility: 6, power: 6, aim: 7, catch: 6 },
      hair: 0x9a7a4a, broom: 'Чистомёт',
      desc: 'Охотник с тяжёлым броском.',
    },
  ],
};

// Формация: позиции игроков относительно своих ворот.
// x — вдоль поля (относительно атаки), y — высота, z — ширина.
export const FORMATION = {
  keeper: { x: 0, y: 8, z: 0 },
  chaser: [
    { x: 40, y: 16, z: -20 },
    { x: 44, y: 12, z: 0 },
    { x: 40, y: 16, z: 20 },
  ],
  beater: [
    { x: 25, y: 9, z: -14 },
    { x: 25, y: 9, z: 14 },
  ],
  seeker: { x: 10, y: 22, z: 0 },
};

export const CONTROLS = [
  ['Клик по экрану', 'захват мыши'],
  ['Мышь влево / вправо', 'поворот'],
  ['Мышь вверх / вниз', 'подъём / спуск'],
  ['ЛКМ', 'бросок квоффла / удар биты (загонщик)'],
  ['ПКМ', 'пас охотнику команды'],
  ['W / S', 'вперёд / назад'],
  ['A / D', 'поворот'],
  ['Пробел / Ctrl', 'вверх / вниз (клавиатура)'],
  ['Shift', 'рывок'],
  ['E', 'пас охотнику команды'],
  ['F', 'бросок квоффла в обруч'],
  ['R', 'удар бита по бладжеру (загонщик)'],
  ['Tab', 'переключить игрока'],
  ['P / Esc', 'пауза'],
];
