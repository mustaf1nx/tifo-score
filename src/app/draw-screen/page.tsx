"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Maximize, Minimize, Play } from "lucide-react";
import { rehearsal, type Presentation, type Reel } from "@/lib/drawScreen";
import "./show.css";

function Confetti() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext("2d");
    if (!ctx || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const w = (el.width = 1600),
      h = (el.height = 900);
    const colors = ["#ff631f", "#fff7dc", "#ffd04c", "#ff9326", "#fff", "#d8350f"];
    const pieces = Array.from({ length: 240 }, (_, i) => ({
      side: i % 2,
      delay: Math.random() * 0.45,
      speed: 120 + Math.random() * 560,
      lift: 670 + Math.random() * 640,
      spin: Math.random() * 14 + 3,
      color: colors[i % colors.length],
    }));
    const start = performance.now();
    let frame = 0;
    function paint(now: number) {
      const t = (now - start) / 1000;
      ctx!.clearRect(0, 0, w, h);
      for (const p of pieces) {
        const a = t - p.delay;
        if (a < 0) continue;
        const x = (p.side ? w : 0) + (p.side ? -1 : 1) * (p.speed * a + 18 * Math.sin(a * p.spin));
        const y = h * 0.8 - p.lift * a + 355 * a * a;
        ctx!.save();
        ctx!.translate(x, y);
        ctx!.rotate(a * p.spin);
        ctx!.fillStyle = p.color;
        ctx!.fillRect(-5, -8, 10 * Math.cos(a * p.spin), 17);
        ctx!.restore();
      }
      if (t < 5) frame = requestAnimationFrame(paint);
    }
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, []);
  return <canvas aria-hidden ref={canvas} />;
}

function Spin({ reel, finish }: { reel: Reel; finish: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  const steps = Math.max(50, Math.min(110, reel.names.length * 3));
  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const el = track.current!;
    const duration = reduce ? 0 : 7000;
    const motion = el.animate(
      [{ transform: "translateY(0)" }, { transform: "translateY(-" + 100 * steps + "%)" }],
      { duration, fill: "forwards", easing: "cubic-bezier(.2,.44,.31,1)" },
    );
    const timer = setTimeout(finish, duration + 650);
    return () => {
      clearTimeout(timer);
      motion.cancel();
    };
  }, [steps, finish]);
  return (
    <div className="reel" aria-hidden>
      <div className="selection" />
      <div className="track" ref={track}>
        {Array.from({ length: steps + 5 }, (_, i) => {
          const name =
            reel.names[
              (((reel.winnerIndex + i - 2 - steps) % reel.names.length) + reel.names.length) %
                reel.names.length
            ];
          return (
            <div key={i} style={{ fontSize: nameSize(name, 9) }}>
              {name}
            </div>
          );
        })}
      </div>
    </div>
  );
}
function nameSize(name: string, limit: number) {
  return "min(" + limit + "vmin," + 110 / Math.max(name.length, 1) + "vw)";
}

export default function DrawScreen() {
  const [show, setShow] = useState<Presentation>({ match: "", prize: "" });
  const [turn, setTurn] = useState(0);
  const [win, setWin] = useState(false);
  const [full, setFull] = useState(false);
  const [direct, setDirect] = useState(false);
  const [pending, setPending] = useState(false);
  function requestDraw() {
    if (!window.opener || window.opener.closed) {
      setDirect(true);
      return;
    }
    if (pending || show.busy || !show.prize || !show.count || show.reel) return;
    if (!window.confirm([
      show.match, "Приз: " + show.prize, "Участников: " + show.count,
      show.repeat ? "Такой приз уже разыгрывали. Будет выбран ещё один победитель." : "",
      "Начать розыгрыш? Победитель получит уведомление.",
    ].filter(Boolean).join("\n\n"))) return;
    setPending(true);
    window.opener.postMessage({type: "tifo-start", data: show}, location.origin);
  }
  function start(data: Presentation) {
    setPending(false);
    setShow(data);
    setTurn((t) => t + 1);
    setWin(false);
  }
  useEffect(() => {
    function receive(event: MessageEvent) {
      if (
        !window.opener ||
        event.source !== window.opener ||
        event.origin !== location.origin ||
        event.data?.type !== "tifo-show"
      )
        return;
      start(event.data.data);
    }
    const sync = () => setFull(!!document.fullscreenElement);
    window.addEventListener("message", receive);
    document.addEventListener("fullscreenchange", sync);
    setDirect(!window.opener);
    window.opener?.postMessage("tifo-ready", location.origin);
    return () => {
      window.removeEventListener("message", receive);
      document.removeEventListener("fullscreenchange", sync);
    };
  }, []);
  const finish = useCallback(() => {
    setWin(true);
    window.opener?.postMessage("tifo-finished", location.origin);
  }, []);
  const { match, prize, reel, demo } = show;
  const winner = reel?.names[reel.winnerIndex] ?? "";
  return (
    <main className="show-stage" data-win={win}>
      <header>
        <div className="show-logo" aria-label="Tifo Score" />
        {demo && <b className="demo-mark">Репетиция</b>}
        <button
          aria-label={full ? "Свернуть" : "На весь экран"}
          onClick={async () => {
            try {
              if (document.fullscreenElement) await document.exitFullscreen();
              else await document.documentElement.requestFullscreen();
            } catch {
              alert("Разверните окно средствами браузера. На компьютере можно нажать F11.");
            }
          }}
        >
          {full ? <Minimize /> : <Maximize />}
        </button>
      </header>
      <div className="show-match">{match}</div>
      <section>
        {win ? (
          <div className="champion" role="status">
            <div className="show-cup" />
            <b>Победитель</b>
            <h1 style={{ fontSize: nameSize(winner, 15) }}>{winner}</h1>
          </div>
        ) : reel ? (
          <Spin key={turn} reel={reel} finish={finish} />
        ) : (
          <div className="standby">
            <div className="show-cup" />
            <h1>Розыгрыш призов</h1>
            {!direct && match && (
              <>
                <button className="start-draw" type="button" onClick={requestDraw}
                  disabled={pending || show.busy || !prize || !show.count}>
                  <Play size="1em" fill="currentColor" />
                  {pending || show.busy ? "Подождите…" : "Начать розыгрыш"}
                </button>
                <div className="start-hint" role="status">
                  {show.error ? "Проверьте розыгрыш в админке" : !prize ? "Укажите приз в админке" :
                    show.count === 0 ? "Пока нет участников" : ""}
                </div>
              </>
            )}
          </div>
        )}
      </section>
      <footer>
        {prize && (
          <>
            <span>Приз</span>
            <strong style={{ fontSize: prize.length > 45 ? "3.2vmin" : "4.6vmin" }}>{prize}</strong>
          </>
        )}
        {direct && (!reel || win) && (
          <button onClick={() => start(rehearsal)}>
            <Play size={17} />
            Репетиция
          </button>
        )}
      </footer>
      {win && <Confetti />}
    </main>
  );
}
