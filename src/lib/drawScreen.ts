export type Reel = { names: string[]; winnerIndex: number };
export type Presentation = {
  match: string;
  prize: string;
  count?: number;
  lastId?: number;
  busy?: boolean;
  error?: string;
  repeat?: boolean;
  reel?: Reel;
  demo?: boolean;
};

export const rehearsal: Presentation = {
  match: "Манчестер Юнайтед — Ноттингем Форест",
  prize: "Шарф United of Almaty",
  demo: true,
  reel: {
    names: [
      "Ерлан Т.",
      "Самат А.",
      "Данияр М.",
      "Мадина Н.",
      "Алихан К.",
      "Илья Р.",
      "Алишер Б.",
      "Санжар С.",
      "Арман Ж.",
      "Максим Д.",
      "Рустем О.",
      "Кайрат Ш.",
    ],
    winnerIndex: 4,
  },
};
