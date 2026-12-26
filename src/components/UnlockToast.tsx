"use client";

import { useEffect, useState } from "react";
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
    // Establish a silent baseline for existing members on this browser.
    if (!readSeen(key)) {
      saveSeen(
        key,
        open.map((a) => a.id),
      );
      return;
    }
    if (current || blocked || collection) return;
    const timer = window.setTimeout(() => {
      if (document.hidden || document.querySelector("dialog[open]")) return;
      const seen = readSeen(key) ?? [];
      const next = open.find((a) => !seen.includes(a.id));
      if (!next) return;
      saveSeen(key, [...seen, next.id]);
      setCurrent(next);
      setPaused(false);
    }, 250);
    return () => clearTimeout(timer);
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
          "Новое достижение. " + current.title + ". Открыто " + earned.length + " из " + items.length}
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
