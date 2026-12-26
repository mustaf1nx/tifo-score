"use client";

import { useEffect, useRef, useState } from "react";
import { X, ChevronRight } from "lucide-react";
import type { Achievement } from "@/lib/achievements";
import { Panel } from "./FanUI";
import { Emblem, TrophyRoom } from "./TrophyRoom";

const memory = new Map<string, string[]>();

function readSeen(key: string) {
  try {
    const ids = JSON.parse(localStorage.getItem(key) ?? "null");
    if (Array.isArray(ids)) return [...new Set<string>([...ids, ...(memory.get(key) ?? [])])];
  } catch {}
  return memory.get(key);
}

function saveSeen(key: string, ids: string[]) {
  memory.set(key, ids);
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {}
}

function FlyingCoin({ amount }: { amount: number }) {
  const source = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const coin = source.current;
    const target = document.querySelector<HTMLElement>("[data-coin-balance] .coin");
    if (!coin || !target || !coin.animate || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    let flight: Animation | undefined, pulse: Animation | undefined;
    let sprite: HTMLElement | undefined;
    const timer = window.setTimeout(() => {
      const from = coin.getBoundingClientRect(),
        to = target.getBoundingClientRect();
      if (!from.width || !to.width || to.top < 0 || to.bottom > innerHeight) return;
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
  }, []);
  return (
    <span className="unlock-amount">
      <span className="coin" ref={source} aria-hidden />+{amount}
      <span className="sr-only"> монет</span>
    </span>
  );
}

export function UnlockToast({ userId, items }: { userId: number; items: Achievement[] }) {
  const key = "tifo:unlocks:" + userId;
  const earned = items.filter((a) => a.unlocked);
  const [current, setCurrent] = useState<Achievement | null>(null);
  const [collection, setCollection] = useState(false);
  const [blocked, setBlocked] = useState(true);
  const [paused, setPaused] = useState(false);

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
    const open = items.filter((a) => a.unlocked);
    const token = (a: Achievement) => (a.grantId ? "grant-" + a.grantId : a.id);
    // Existing unpaid badges stay silent. Paid notices are claimed once across devices.
    if (!readSeen(key)) saveSeen(key, open.filter((a) => !a.pendingNotice).map(token));
    if (current || blocked || collection) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const seen = readSeen(key) ?? [];
      for (const item of open) {
        const id = token(item);
        if (seen.includes(id) || (item.grantId && !item.pendingNotice)) continue;
        if (cancelled || document.hidden || document.querySelector("dialog[open]")) return;
        let reward = 0;
        if (item.grantId) {
          try {
            const response = await fetch("/api/me/achievement-notice", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: item.grantId }),
            });
            if (!response.ok) return;
            const result = await response.json();
            if (result.points === null) continue;
            reward = result.points;
          } catch {
            return;
          }
        }
        saveSeen(key, [...seen, id]);
        setCurrent({ ...item, reward });
        setPaused(false);
        return;
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [key, items, current, blocked, collection]);

  useEffect(() => {
    if (!current || blocked || paused) return;
    const timer = window.setTimeout(() => setCurrent(null), 5600);
    return () => clearTimeout(timer);
  }, [current, blocked, paused]);

  return (
    <>
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {current &&
          !blocked &&
          "Новое достижение. " +
            current.title +
            (current.reward ? ". Плюс " + current.reward + " монет" : "") +
            ". Открыто " +
            earned.length +
            " из " +
            items.length}
      </div>
      {current && !blocked && (
        <aside
          key={current.id}
          className="unlock-toast"
          aria-label="Новое достижение"
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse") setPaused(true);
          }}
          onPointerLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setCurrent(null);
          }}
        >
          <button
            className="unlock-open"
            type="button"
            aria-label={current.title + ". Открыть коллекцию"}
            onClick={() => {
              setCurrent(null);
              setCollection(true);
            }}
          >
            <Emblem item={current} />
            <span>
              <small>Достижение открыто</small>
              <strong>{current.title}</strong>
              {!!current.reward && <FlyingCoin amount={current.reward} />}
              <span>
                {earned.length === items.length
                  ? "Коллекция собрана!"
                  : "Коллекция · " + earned.length + " из " + items.length}{" "}
                <ChevronRight size={14} />
              </span>
            </span>
          </button>
          <button
            type="button"
            aria-label="Скрыть уведомление"
            className="unlock-close"
            onClick={() => setCurrent(null)}
          >
            <X size={17} />
          </button>
        </aside>
      )}
      {collection && (
        <Panel title="Достижения" close={() => setCollection(false)} className="trophy-panel">
          <TrophyRoom items={items} />
        </Panel>
      )}
    </>
  );
}
