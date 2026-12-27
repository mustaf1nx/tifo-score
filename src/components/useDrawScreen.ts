"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { rehearsal, type Presentation } from "@/lib/drawScreen";

export function useDrawScreen() {
  const target = useRef<Window | null>(null);
  const current = useRef<Presentation | null>(null);
  const [connected, setConnected] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const send = useCallback((data: Presentation) => {
    current.current = data;
    if (!target.current || target.current.closed) return;
    setPlaying(!!data.reel);
    target.current.postMessage({ type: "tifo-show", data }, location.origin);
  }, []);
  useEffect(() => {
    function receive(e: MessageEvent) {
      if (!target.current || e.origin !== location.origin || e.source !== target.current) return;
      if (e.data === "tifo-ready" && current.current) {
        setConnected(true);
        send(current.current);
      }
      if (e.data === "tifo-finished") setPlaying(false);
    }
    window.addEventListener("message", receive);
    const timer = setInterval(() => {
      if (target.current?.closed) {
        target.current = null;
        setConnected(false);
        setPlaying(false);
      }
    }, 800);
    return () => {
      clearInterval(timer);
      window.removeEventListener("message", receive);
    };
  }, [send]);
  function launch(data: Presentation) {
    setBlocked(false);
    if (target.current && !target.current.closed) {
      send(data);
      target.current.focus();
      return;
    }
    current.current = data;
    target.current = window.open("/draw-screen", "_blank", "popup,width=1280,height=800");
    if (!target.current) setBlocked(true);
  }
  return { connected, playing, blocked, send, launch, practice: () => launch(rehearsal) };
}
