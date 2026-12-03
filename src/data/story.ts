/** Сюжетные данные: 3 главы, диалоги, квесты. */

export interface DialogueLine {
  speaker: string;
  text: string;
}

export interface QuestDef {
  id: string;
  chapter: number;
  title: string;
  desc: string;
  /** Тип цели: talk | kill | collect | open | boss */
  objectiveType: 'talk' | 'kill' | 'collect' | 'open' | 'boss';
  objectiveTarget: string;
  objectiveCount: number;
  rewardCoins: number;
  rewardPotions: number;
  rewardCrystals: number;
  /** Что открывает выполнение (портал). */
  unlocks?: 'forest' | 'ruins';
}

export const CHAPTERS = [
  { n: 1, title: 'Глава 1: Пробуждение' },
  { n: 2, title: 'Глава 2: Тёмный лес' },
  { n: 3, title: 'Глава 3: Древние руины' },
];

/** Вступительная заставка (новая игра). */
export const INTRO_CUTSCENE: DialogueLine[] = [
  { speaker: 'Рассказчик', text: 'Давным-давно в горах спал Древний Страж. Люди построили деревню у подножия и жили спокойно.' },
  { speaker: 'Рассказчик', text: 'Но в ночь, когда погасли звёзды, Страж проснулся... и деревня опустела. Все разбежались.' },
  { speaker: 'Староста', text: 'Ты... ты проснулся? Слава горам! Я уже думал, что остался один.' },
  { speaker: 'Староста', text: 'Слушай внимательно. Кристаллы света, что питали деревню, разлетелись по округе. Без них портал в лес не откроется.' },
  { speaker: 'Староста', text: 'Собери 3 кристалла, и я открою тебе путь в Тёмный лес. Там ты найдёшь Амулет, а дальше — руины и самого Стража.' },
  { speaker: 'Герой', text: 'Я готов. Покажи, где искать кристаллы.' },
  { speaker: 'Староста', text: 'Один в сундуке у дома, остальные — у монстров. Торговец даст тебе зелье. Удачи, герой!' },
];

export const QUESTS: QuestDef[] = [
  {
    id: 'q1', chapter: 1, title: 'Встреча со старостой',
    desc: 'Поговори со старостой деревни.',
    objectiveType: 'talk', objectiveTarget: 'elder', objectiveCount: 1,
    rewardCoins: 20, rewardPotions: 0, rewardCrystals: 0,
  },
  {
    id: 'q2', chapter: 1, title: 'Снабжение',
    desc: 'Зайди к торговцу и забери зелье.',
    objectiveType: 'talk', objectiveTarget: 'merchant', objectiveCount: 1,
    rewardCoins: 0, rewardPotions: 1, rewardCrystals: 0,
  },
  {
    id: 'q3', chapter: 1, title: 'Кристаллы света',
    desc: 'Собери 3 кристалла: загляни в сундук и победи монстров.',
    objectiveType: 'collect', objectiveTarget: 'crystal', objectiveCount: 3,
    rewardCoins: 0, rewardPotions: 0, rewardCrystals: 0, unlocks: 'forest',
  },
  {
    id: 'q4', chapter: 2, title: 'Зачистка леса',
    desc: 'Победи 8 монстров в Тёмном лесу.',
    objectiveType: 'kill', objectiveTarget: 'forest', objectiveCount: 8,
    rewardCoins: 50, rewardPotions: 1, rewardCrystals: 0,
  },
  {
    id: 'q5', chapter: 2, title: 'Амулет леса',
    desc: 'Открой сундук в глубине леса и забери Амулет.',
    objectiveType: 'open', objectiveTarget: 'forest-chest', objectiveCount: 1,
    rewardCoins: 0, rewardPotions: 0, rewardCrystals: 0, unlocks: 'ruins',
  },
  {
    id: 'q6', chapter: 3, title: 'Древний Страж',
    desc: 'Победи Древнего Стража в руинах.',
    objectiveType: 'boss', objectiveTarget: 'boss', objectiveCount: 1,
    rewardCoins: 200, rewardPotions: 2, rewardCrystals: 0,
  },
];

export const NPC_DIALOGUES: Record<string, DialogueLine[]> = {
  elder_first: [
    { speaker: 'Староста', text: 'Ты проснулся! Слушай: собери 3 кристалла света — один в сундуке у дома, остальные выбивай из монстров.' },
    { speaker: 'Староста', text: 'Торговец даст зелье. Когда кристаллы будут у тебя — приходи, открою портал в лес.' },
  ],
  elder_wait: [
    { speaker: 'Староста', text: 'Кристаллы света ещё не все собраны. Ищи сундук в деревне и не дай монстрам спуску!' },
  ],
  elder_forest_open: [
    { speaker: 'Староста', text: 'Отлично! Кристаллы на месте. Открываю портал в Тёмный лес.' },
    { speaker: 'Староста', text: 'В лесу зачисти тропы от монстров и найди Амулет в сундуке. Без него руины не откроются.' },
  ],
  elder_forest: [
    { speaker: 'Староста', text: 'Лес кишит монстрами. Зачисти его, найди Амулет — и возвращайся за печатью руин.' },
  ],
  elder_ruins_open: [
    { speaker: 'Староста', text: 'Амулет у тебя? Тогда держи печать руин. Внутри спит Древний Страж.' },
    { speaker: 'Староста', text: 'Он стар и силён, но у него есть слабое место — ядро на груди. Бей в него!' },
  ],
  elder_ruins: [
    { speaker: 'Староста', text: 'Страж ждёт в руинах. Не забудь зелья и рывок — он медленный, но бьёт больно.' },
  ],
  elder_victory: [
    { speaker: 'Староста', text: 'Страж повержен! Деревня спасена. Ты — настоящий герой, и горы будут петь о тебе.' },
  ],
  merchant_first: [
    { speaker: 'Торговец', text: 'О, герой! Держи зелье — бесплатно, за рекламу. Нажми Q или кнопку ЗЕЛ, когда ранен.' },
    { speaker: 'Торговец', text: 'Монстры иногда роняют кристаллы и монеты. Сундуки — тоже. Удачи!' },
  ],
  merchant_idle: [
    { speaker: 'Торговец', text: 'Кристаллы светятся в темноте. В лесу ищи сундук за деревьями — там что-то блестит...' },
  ],
  villager_idle: [
    { speaker: 'Житель', text: 'Говорят, в лесу за густыми деревьями спрятан тайный сундук. Только тсс!' },
    { speaker: 'Житель', text: 'А в руинах лава... Не наступай на неё, герой.' },
  ],
  smith_idle: [
    { speaker: 'Кузнец', text: 'Твой меч неплохо держит форму. Если найдёшь в руинах древнюю наковальню — меч станет острее.' },
    { speaker: 'Кузнец', text: 'Рывок (K) делает тебя неуязвимым на мгновение. Пользуйся в бою со Стражем!' },
  ],
};

export const BOSS_INTRO: DialogueLine[] = [
  { speaker: 'Древний Страж', text: '...ТЫ СМЕЕШЬ БУДИТЬ МЕНЯ, МАЛЕНЬКИЙ ЧЕЛОВЕК?...' },
  { speaker: 'Герой', text: 'Деревня ждёт мира. Отойди с дороги!' },
  { speaker: 'Древний Страж', text: 'ТОГДА ПОЛУЧИ... УДАР ГОР!' },
];

export const VICTORY_LINES: DialogueLine[] = [
  { speaker: 'Рассказчик', text: 'Древний Страж рухнул. Горы снова уснули, а деревня ожила.' },
  { speaker: 'Рассказчик', text: 'Герой вернулся домой героем. И это — только начало его пути.' },
];

export const PORTAL_LOCKED: Record<string, string> = {
  forest: 'Портал заперт. Староста откроет его, когда ты соберёшь 3 кристалла.',
  ruins: 'Портал заперт. Нужна печать руин — её даёт староста за Амулет леса.',
};
