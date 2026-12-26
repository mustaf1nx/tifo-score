import type { CSSProperties } from "react";
import {
  Check,
  Crown,
  Flame,
  Handshake,
  LockKeyhole,
  Medal,
  ScanLine,
  Target,
  Ticket,
  Trophy,
  Brain,
} from "lucide-react";
import type { Achievement } from "@/lib/achievements";

const badges: Record<string, [typeof Trophy, string, string]> = {
  first_visit: [Ticket, "#ff8b38", "Отметьтесь на первом просмотре клуба"],
  iron_fan: [Flame, "#ff5138", "Посетите 3 просмотра подряд"],
  legend: [Trophy, "#ffc439", "Посетите 5 просмотров клуба"],
  sniper: [Target, "#3ee0b4", "Угадайте точный счёт матча"],
  oracle: [ScanLine, "#64baff", "Сделайте 3 прогноза на матчи"],
  quiz_master: [Brain, "#b591ff", "Ответьте верно на все вопросы квиза"],
  ambassador: [Handshake, "#66d8ed", "Пригласите друга по ссылке и дождитесь его первого просмотра"],
  vip_member: [Crown, "#ffda70", "Активируйте подписку Tifo VIP"],
};

export function Emblem({ item }: { item: Achievement }) {
  const [Icon, color] = badges[item.id] ?? [Medal, "#ff7733"];
  const unlocked = item.unlocked;
  return (
    <div
      className="trophy-emblem"
      aria-hidden
      style={{ "--metal": unlocked ? color : "#707079" } as CSSProperties}
    >
      <div>
        <Icon strokeWidth={2.25} />
      </div>
      <span>{unlocked ? <Check strokeWidth={3.5} /> : <LockKeyhole />}</span>
    </div>
  );
}

function Badge({ item }: { item: Achievement }) {
  const [, color, task] = badges[item.id] ?? [Medal, "#ff7733", item.description];
  const { unlocked, progress } = item;
  return (
    <li style={{ "--metal": color } as CSSProperties}>
      <Emblem item={item} />
      <div className="trophy-info">
        <strong>{item.title}</strong>
        {!!item.reward && (!item.grantId || unlocked) && <span className="badge-payout"><span className="coin" aria-hidden/>+{item.reward}<span className="sr-only"> монет</span></span>}
        <p>{unlocked ? item.description : task}</p>
        {!unlocked && progress && (
          <div className="trophy-meter">
            <progress aria-label={item.title} max={progress.target} value={progress.current} />
            <b>
              {progress.current} / {progress.target}
            </b>
          </div>
        )}
      </div>
    </li>
  );
}

export function TrophyRoom({ items }: { items: Achievement[] }) {
  const earned = items.filter((a) => a.unlocked);
  const locked = items.filter((a) => !a.unlocked);
  return (
    <div className="trophy-room">
      <div className="trophy-total">
        <div>
          <Trophy size={18} aria-hidden />
          {!locked.length ? "Коллекция собрана!" : "Открыто"}
          <b>
            {earned.length} из {items.length}
          </b>
        </div>
        <div aria-hidden>
          {items.map((a, i) => (
            <i key={a.id} data-lit={i < earned.length} />
          ))}
        </div>
      </div>
      {!!earned.length && (
        <section>
          <h3>
            Ваши награды <span>{earned.length}</span>
          </h3>
          <ul className="trophy-earned">
            {earned.map((a) => (
              <Badge key={a.id} item={a} />
            ))}
          </ul>
        </section>
      )}
      {!!locked.length && (
        <section>
          <h3>
            Закрытые <span>{locked.length}</span>
          </h3>
          <ul className="trophy-locked">
            {locked.map((a) => (
              <Badge key={a.id} item={a} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
