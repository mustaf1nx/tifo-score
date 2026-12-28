export const giftStatuses = { requested: "Ожидает", issued: "Выдано", cancelled: "Отменено" } as const;
export type GiftStatus = keyof typeof giftStatuses;
export const historySize = 12;
export type GiftEntry = {
  id: number;
  name: string;
  card: string | null;
  status: GiftStatus;
  ordered: string;
  issued: string | null;
  cancelled: string | null;
  actor: string | null;
  coins: number | null;
  refund: number | null;
  refunded: string | null;
};
export type GiftReport = {
  title: string;
  stock: number | null;
  requested: number;
  issued: number;
  cancelled: number;
  total: number;
  matched: number;
  entries: GiftEntry[];
};
export function giftDate(local: string | null) {
  if (!local) return "Дата не сохранена";
  const [date, time] = local.split(" ");
  return date.split("-").reverse().join(".") + ", " + time.slice(0, 5);
}
