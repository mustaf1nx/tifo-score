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
      const bend = from.left > innerWidth / 2 ? -46 : 46;
      sprite = document.createElement("span");
      sprite.className = "coin flying-award";
      sprite.setAttribute("aria-hidden", "true");
      sprite.style.left = from.left + "px";
      sprite.style.top = from.top + "px";
      document.body.appendChild(sprite);
      flight = sprite.animate(
        [
          { transform: "scale(1)" },
          { transform: "translate(" + bend + "px,-38px) scale(1.45) rotate(-25deg)", offset: 0.22 },
          {
            transform:
              "translate(" + (x * 0.58 + bend) + "px," + y * 0.62 + "px) scale(1.15) rotate(160deg)",
            offset: 0.65,
          },
          { transform: "translate(" + x + "px," + y + "px) scale(.85) rotate(360deg)" },
        ],
        { duration: 880, easing: "cubic-bezier(.35,.03,.38,1)" },
      );
      flight.onfinish = () => {
        sprite?.remove();
        pulse = target.animate(
          [
            { transform: "scale(1)" },
            { transform: "scale(1.55)", filter: "brightness(1.55)" },
            { transform: "scale(1)" },
          ],
          { duration: 420 },
        );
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
