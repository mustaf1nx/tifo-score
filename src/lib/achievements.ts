export const achievementDefaults: Record<string,number> = {
  first_visit:5, iron_fan:15, legend:25, sniper:10, oracle:5, quiz_master:10, ambassador:15, vip_member:20
};
export interface Achievement {
  reward?: number;
  grantId?: number;
  pendingNotice?: boolean;
  id: string;
  emoji: string;
  title: string;
  description: string;
  unlocked: boolean;
  progress?: { current: number; target: number };
}

export interface AchievementStats {
  attendanceCount: number;
  streak: number;
  predictionsCount: number;
  exactScoreCount: number;
  perfectQuizCount: number;
  referralsConverted: number;
  vipActive: boolean;
}

export function computeAchievements(s: AchievementStats): Achievement[] {
  return [
    {
      id: "first_visit",
      emoji: "🎟️",
      title: "Первый просмотр",
      description: "Отметился на первом просмотре клуба",
      unlocked: s.attendanceCount >= 1,
    },
    {
      id: "iron_fan",
      emoji: "🔥",
      title: "Железный фан",
      description: "Серия 3+ просмотров подряд",
      progress: { current: Math.min(s.streak, 3), target: 3 },
      unlocked: s.streak >= 3,
    },
    {
      id: "legend",
      emoji: "🏟️",
      title: "Легенда трибун",
      description: "5 и более посещённых просмотров",
      progress: { current: Math.min(s.attendanceCount, 5), target: 5 },
      unlocked: s.attendanceCount >= 5,
    },
    {
      id: "sniper",
      emoji: "🎯",
      title: "Снайпер",
      description: "Угадал точный счёт матча",
      unlocked: s.exactScoreCount >= 1,
    },
    {
      id: "oracle",
      emoji: "🔮",
      title: "Прогнозист",
      description: "Сделал 3 и более прогнозов",
      progress: { current: Math.min(s.predictionsCount, 3), target: 3 },
      unlocked: s.predictionsCount >= 3,
    },
    {
      id: "quiz_master",
      emoji: "🧠",
      title: "Знаток клуба",
      description: "Прошёл квиз на 100%",
      unlocked: s.perfectQuizCount >= 1,
    },
    {
      id: "ambassador",
      emoji: "🤝",
      title: "Амбассадор",
      description: "Привёл друга на просмотр",
      unlocked: s.referralsConverted >= 1,
    },
    {
      id: "vip_member",
      emoji: "👑",
      title: "VIP-член клуба",
      description: "Активная подписка Tifo VIP",
      unlocked: s.vipActive,
    },
  ];
}
