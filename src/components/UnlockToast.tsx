"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CoinNotice } from "@/lib/useMe";
import { flushSync } from "react-dom";
import {
  Ticket,
  Goal,
  Target,
  Brain,
  Cake,
  Users,
  Star,
  Gift,
  Trophy,
  X,
  ChevronRight,
} from "lucide-react";
import type { Achievement } from "@/lib/achievements";
import { Panel } from "./FanUI";
import { Emblem, TrophyRoom } from "./TrophyRoom";

function FlyingCoin({
  amount,
  onLand,
  arrived,
}: {
  amount: number;
  onLand: () => void;
  arrived: boolean;
}) {
  const alreadyLanded = useRef(arrived);
  const source = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (alreadyLanded.current) return;
    const coin = source.current;
    const target = document.querySelector<HTMLElement>("[data-coin-balance] .coin");
    if (!coin || !target || !coin.animate || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return onLand();
    let flight: Animation | undefined, pulse: Animation | undefined;
    let sprite: HTMLElement | undefined;
    const timer = window.setTimeout(() => {
      const from = coin.getBoundingClientRect(),
        to = target.getBoundingClientRect();
      if (!from.width || !to.width || to.top < 0 || to.bottom > innerHeight) return onLand();
      const x = to.left + to.width / 2 - from.left - from.width / 2;
      const y = to.top + to.height / 2 - from.top - from.height / 2;
      const center = from.left + from.width / 2;
      const bend =
        center > innerWidth / 2 ? -Math.min(110, innerWidth * 0.24) : Math.min(110, innerWidth * 0.24);
      const duration = 1450;
      sprite = document.createElement("span");
      sprite.className = "flying-award";
      sprite.setAttribute("aria-hidden", "true");
      sprite.style.left = from.left + "px";
      sprite.style.top = from.top + "px";
      const rotor = document.createElement("span");
      rotor.className = "award-rotor";
      // Thin stacked discs keep the rim visible when the faces are edge-on.
      for (let i = -4; i <= 4; i++) {
        const layer = document.createElement("span");
        const face = Math.abs(i) === 4;
        layer.className = face ? "coin award-face" : "award-edge";
        layer.style.transform = "translateZ(" + i * 0.42 + "px)" + (i === -4 ? " rotateY(180deg)" : "");
        rotor.appendChild(layer);
      }
      sprite.appendChild(rotor);
      document.body.appendChild(sprite);
      const path = Array.from({ length: 61 }, (_, i) => {
        const t = i / 60;
        const travel = t * t * (2 - t);
        const dx = x * travel + bend * Math.sin(Math.PI * t);
        const dy = y * travel - 42 * Math.sin(Math.PI * t);
        const scale = 1 + 1.48 * Math.sin(Math.PI * Math.pow(t, 0.72));
        return { transform: `translate3d(${dx}px,${dy}px,0) scale(${scale})` };
      });
      flight = sprite.animate(path, { duration, fill: "forwards" });
      rotor.animate(
        [
          { transform: "rotateZ(0deg) rotateX(0deg) rotateY(0deg)" },
          { transform: "rotateZ(-26deg) rotateX(17deg) rotateY(180deg)", offset: 0.21 },
          { transform: "rotateZ(16deg) rotateX(-12deg) rotateY(360deg)", offset: 0.48 },
          { transform: "rotateZ(26deg) rotateX(14deg) rotateY(540deg)", offset: 0.7 },
          { transform: "rotateZ(0deg) rotateX(0deg) rotateY(720deg)" },
        ],
        { duration, easing: "cubic-bezier(.24,.08,.68,1)" },
      );
      flight.onfinish = () => {
        if (!sprite) return;
        flushSync(onLand);
        rotor.remove();
        for (let i = 0; i < 8; i++) {
          const spark = document.createElement("i");
          sprite.appendChild(spark);
          const angle = (i * Math.PI) / 4;
          const r = i % 2 === 0 ? 29 : 22;
          spark.animate(
            [
              { transform: "scale(0)", opacity: 0 },
              {
                transform: `translate(${Math.cos(angle) * 14}px,${Math.sin(angle) * 14}px) scale(1)`,
                opacity: 1,
                offset: 0.25,
              },
              {
                transform: `translate(${Math.cos(angle) * r}px,${Math.sin(angle) * r}px) scale(.2)`,
                opacity: 0,
              },
            ],
            { duration: 400, easing: "ease-out", fill: "both" },
          );
        }
        pulse = target.animate(
          [
            { transform: "scale(.9)" },
            {
              transform: "scale(1.55)",
              filter: "brightness(1.6) drop-shadow(0 0 6px #ffad28)",
              offset: 0.32,
            },
            { transform: "scale(.94)", offset: 0.75 },
            { transform: "scale(1)" },
          ],
          { duration: 440 },
        );
        pulse.onfinish = () => sprite?.remove();
      };
    }, 1050);
    return () => {
      clearTimeout(timer);
      flight?.cancel();
      pulse?.cancel();
      sprite?.remove();
    };
  }, [onLand]);
  return (
    <span className="unlock-amount">
      <span className="coin" ref={source} aria-hidden />+{amount}
      <span className="sr-only"> монет</span>
    </span>
  );
}

const reasons: Record<CoinNotice["type"], [string, typeof Trophy]> = {
  attendance: ["Посещение матча", Ticket],
  prediction_exact: ["Точный счёт", Target],
  prediction_outcome: ["Угадали исход", Goal],
  manual_adjustment: ["Бонус от клуба", Gift],
  quiz: ["Награда за квиз", Brain],
  birthday: ["С днём рождения!", Cake],
  referral: ["Бонус за приглашение", Users],
  motm: ["Игрок матча", Star],
  achievement: ["Достижение открыто", Trophy],
};

export function UnlockToast({
  items,
  next,
  onLand,
}: {
  items: Achievement[];
  next?: CoinNotice;
  onLand: (id: number) => void;
}) {
  const [current, setCurrent] = useState<CoinNotice | null>(null);
  const [collection, setCollection] = useState(false);
  const [blocked, setBlocked] = useState(true);
  const [paused, setPaused] = useState(false);
  const [arrived, setArrived] = useState(false);
  const delivered = useRef(new Set<number>());
  const earned = items.filter((a) => a.unlocked).length;
  const land = useCallback(() => {
    if (!current || delivered.current.has(current.id)) return;
    delivered.current.add(current.id);
    setArrived(true);
    onLand(current.id);
    // Acknowledge only on arrival so navigation mid-flight doesn't lose the notice.
    void fetch("/api/me/achievement-notice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: current.id }),
      keepalive: true,
    }).catch(() => {});
  }, [current, onLand]);

  function dismiss() {
    land();
    setCurrent(null);
  }
  useEffect(() => {
    const check = () => setBlocked(document.hidden || !!document.querySelector("dialog[open]"));
    const observer = new MutationObserver(check);
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["open"],
    });
    document.addEventListener("visibilitychange", check);
    check();
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  useEffect(() => {
    if (current || !next || blocked || collection) return;
    const timer = window.setTimeout(() => {
      if (document.hidden || document.querySelector("dialog[open]")) return;
      setPaused(false);
      setArrived(false);
      setCurrent(next);
    }, 200);
    return () => clearTimeout(timer);
  }, [current, next, collection, blocked]);

  useEffect(() => {
    if (!current || blocked || paused || (!arrived && current.points > 0)) return;
    const timer = window.setTimeout(
      () => {
        land();
        setCurrent(null);
      },
      next && arrived ? 950 : 2800,
    );
    return () => clearTimeout(timer);
  }, [current, blocked, paused, arrived, next, land]);

  useEffect(() => {
    if (current && !arrived && current.id !== next?.id) setCurrent(null);
  }, [current, arrived, next]);
  if (collection)
    return (
      <Panel title="Достижения" close={() => setCollection(false)} className="trophy-panel">
        <TrophyRoom items={items} />
      </Panel>
    );
  if (!current || blocked || (!arrived && current.id !== next?.id)) return null;
  const award = items.find((a) => a.id === current.badge);
  const [reason, Icon] = reasons[current.type] ?? ["Начисление монет", Gift];
  const title = award?.title ?? reason;
  const caption = award ? "Достижение открыто" : "Монеты начислены";
  const content = (
    <>
      {award ? (
        <Emblem item={{ ...award, unlocked: true }} />
      ) : (
        <span className="credit-icon" aria-hidden>
          <Icon size={26} />
        </span>
      )}
      <span>
        <small>{caption}</small>
        <strong>{title}</strong>
        {current.points > 0 && <FlyingCoin amount={current.points} onLand={land} arrived={arrived} />}
        {award && (
          <span>
            {earned === items.length
              ? "Коллекция собрана!"
              : "Коллекция · " + earned + " из " + items.length}
            <ChevronRight size={14} />
          </span>
        )}
      </span>
    </>
  );
  return (
    <aside
      className="unlock-toast"
      aria-label={caption}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setPaused(true);
      }}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === "Escape") dismiss();
      }}
    >
      <span role="status" className="sr-only">
        {title}. Плюс {current.points} монет
      </span>
      {award ? (
        <button
          className="unlock-open"
          type="button"
          aria-label={title + ". Открыть коллекцию"}
          onClick={() => {
            dismiss();
            setCollection(true);
          }}
        >
          {content}
        </button>
      ) : (
        <div className="unlock-open">{content}</div>
      )}
      <button type="button" aria-label="Скрыть уведомление" className="unlock-close" onClick={dismiss}>
        <X size={17} />
      </button>
    </aside>
  );
}
