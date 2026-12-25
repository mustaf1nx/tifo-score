"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Keyboard, Send } from "lucide-react";

interface QrScannerWidgetProps {
  onCodeDetected: (code: string) => Promise<void>;
  busy?: boolean;
}

export function QrScannerWidget({ onCodeDetected, busy }: QrScannerWidgetProps) {
  const [phase, setPhase] = useState<"idle" | "starting" | "active">("idle");
  const cameraActive = phase === "active";
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState("");
  const scannerRef = useRef<{
    stop: () => Promise<void>;
    clear: () => void;
  } | null>(null);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const inFlightRef = useRef(false);
  const callbackRef = useRef(onCodeDetected);

  useEffect(() => {
    callbackRef.current = onCodeDetected;
  }, [onCodeDetected]);

  async function stopCamera() {
    const inst = scannerRef.current;
    scannerRef.current = null;
    setPhase("idle");
    if (inst) {
      try {
        await inst.stop();
      } catch {
        // ignore
      }
      try {
        inst.clear();
      } catch {
        // ignore
      }
    }
  }

  async function startCamera() {
    setCameraError(null);
    setPhase("starting");
    // Let React render the visible container first: html5-qrcode needs a non-zero width
    await new Promise((r) => setTimeout(r, 60));
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const html5QrCode = new Html5Qrcode("tifo-qr-reader");
      scannerRef.current = html5QrCode;

      await html5QrCode.start(
        { facingMode: "environment" },
        {
          fps: 12,
          qrbox: { width: 240, height: 240 },
          aspectRatio: 1.0,
        },
        async (decodedText) => {
          const code = decodedText.trim();
          const now = Date.now();
          // Throttle identical QR frames for 2.5s while allowing instant next-person scans
          if (
            code === lastScanRef.current.code &&
            now - lastScanRef.current.at < 2500
          ) {
            return;
          }
          if (inFlightRef.current) return;

          lastScanRef.current = { code, at: now };
          inFlightRef.current = true;
          try {
            await callbackRef.current(code);
          } finally {
            inFlightRef.current = false;
          }
        },
        () => {
          // ignore per-frame decode misses
        }
      );

      setPhase("active");
    } catch (err) {
      scannerRef.current = null;
      setPhase("idle");
      const msg =
        err instanceof Error ? err.message : "Не удалось запустить камеру";
      setCameraError(
        `Камера недоступна (${msg}). На телефоне для камеры нужен HTTPS. Ниже можно ввести номер карты вручную.`
      );
    }
  }

  useEffect(() => {
    return () => {
      const inst = scannerRef.current;
      scannerRef.current = null;
      if (inst) {
        inst
          .stop()
          .then(() => inst.clear())
          .catch(() => {});
      }
    };
  }, []);

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = manualCode.trim();
    if (!trimmed || busy) return;
    await onCodeDetected(trimmed);
    setManualCode("");
  }

  return (
    <div className="space-y-3">
      {/* Camera viewport */}
      <div className="overflow-hidden rounded-3xl border border-white/12 bg-[#0b0d12]">
        <div
          id="tifo-qr-reader"
          className={`w-full ${phase !== "idle" ? "min-h-[280px]" : "hidden"}`}
        />

        {phase === "starting" && (
          <div className="px-4 py-3 text-center text-xs text-zinc-400">
            Запускаем камеру… Разрешите доступ в браузере.
          </div>
        )}

        {phase === "idle" && (
          <div className="flex flex-col items-center justify-center px-6 py-10 text-center space-y-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#da291c]/15 text-[#ff453a]">
              <Camera className="h-7 w-7" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-white">
                Сканер QR-карт на входе
              </div>
              <div className="mt-1 text-xs text-zinc-400">
                Непрерывное сканирование без перезагрузки страницы
              </div>
            </div>
            <button
              type="button"
              onClick={startCamera}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#da291c] px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-red-950/50 transition active:scale-95 hover:bg-[#e83426]"
            >
              <Camera className="h-4 w-4" />
              <span>Включить камеру</span>
            </button>
          </div>
        )}

        {cameraActive && (
          <div className="flex items-center justify-between border-t border-white/10 bg-[#13161d] px-4 py-2.5">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-400">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
              Камера активна — наведите на QR участника
            </span>
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:bg-white/15"
            >
              <CameraOff className="h-3.5 w-3.5" />
              Стоп
            </button>
          </div>
        )}
      </div>

      {cameraError && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-200">
          {cameraError}
        </div>
      )}

      {/* Manual input fallback for dim bars or quick testing */}
      <form
        onSubmit={handleManualSubmit}
        className="flex items-center gap-2 rounded-2xl border border-white/10 bg-[#13161d] p-2"
      >
        <Keyboard className="ml-2 h-4 w-4 shrink-0 text-zinc-500" />
        <input
          type="text"
          value={manualCode}
          onChange={(e) => setManualCode(e.target.value)}
          placeholder="Вручную: TS-0001, номер (1), QR-код или телефон"
          className="w-full bg-transparent px-1 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || !manualCode.trim()}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white/12 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/20 disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
          Отметить
        </button>
      </form>
    </div>
  );
}
