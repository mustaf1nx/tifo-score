"use client";
import { useState, useEffect, useCallback, useRef } from "react";

export function useRewardImages(enabled = true, onCatalogChange?: () => void) {
  const [images, setImages] = useState<Record<string, string>>({});
  const lastKeys = useRef<string | null>(null);
  const onChange = useRef(onCatalogChange);
  useEffect(() => {
    onChange.current = onCatalogChange;
  }, [onCatalogChange]);
  const sequence = useRef(0);
  const reload = useCallback(async () => {
    const request = ++sequence.current;
    const res = await fetch("/api/reward-images", { cache: "no-store" });
    if (!res.ok) throw new Error("Не удалось обновить изображения");
    const current = await res.json();
    if (request !== sequence.current) return;
    const keys = Object.keys(current).sort().join(",");
    if (lastKeys.current !== null && lastKeys.current !== keys) onChange.current?.();
    lastKeys.current = keys;
    setImages((prev) =>
      Object.keys(prev).length === Object.keys(current).length &&
      Object.keys(current).every((k) => prev[k] === current[k])
        ? prev
        : current,
    );
  }, []);
  useEffect(() => {
    if (!enabled) return;
    const channel =
      typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("reward-images") : null;
    const update = () => {
      if (!document.hidden) void reload().catch(() => {});
    };
    if (channel) channel.onmessage = update;
    update();
    const t = setInterval(update, 5000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(t);
      channel?.close();
      document.removeEventListener("visibilitychange", update);
    };
  }, [enabled, reload]);
  return { images, reload };
}
export function notifyImages() {
  if (typeof BroadcastChannel !== "undefined") {
    const c = new BroadcastChannel("reward-images");
    c.postMessage("refresh");
    c.close();
  }
}
