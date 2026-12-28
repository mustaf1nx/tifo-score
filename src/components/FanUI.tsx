"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export function Coins({ amount, plus = false }: { amount: number; plus?: boolean }) {
  return (
    <span className="ts-coins">
      <span className="coin" aria-hidden />
      {plus && amount > 0 ? "+" : ""}
      {amount}
      <span className="sr-only"> Tifo Coins</span>
    </span>
  );
}

export function Panel({
  title,
  className = "",
  close,
  children,
}: {
  title: string;
  className?: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = old;
    };
  }, []);
  return (
    <dialog
      className={"ts-panel " + className}
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div>
        <div className="ts-panel-top">
          <h2>{title}</h2>
          <button aria-label="Закрыть" onClick={close}>
            <X size={20} />
          </button>
        </div>
        <div className="space-y-4">{children}</div>
      </div>
    </dialog>
  );
}

export function Progress({ value, total }: { value: number; total: number }) {
  return (
    <progress
      className="ts-progress"
      aria-label="Прогресс"
      value={Math.max(0, value)}
      max={total || 1}
    />
  );
}
