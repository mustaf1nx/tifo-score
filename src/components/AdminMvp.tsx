"use client";
import { useState } from "react";
import { Trophy, RefreshCw } from "lucide-react";
type Poll = { automatic: boolean; ready: boolean; candidates: string[]; votesCount: number };
export default function AdminMvp({
  match,
  onReload,
  notify,
}: {
  match: { id: number; motm_poll?: Poll | null; status: string };
  onReload: () => Promise<void>;
  notify: (type: "ok" | "err", text: string) => void;
}) {
  const poll = match.motm_poll;
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<string>();
  const locked = !!poll?.votesCount;
  async function save(sync: boolean) {
    if (busy || locked) return;
    if (sync && poll && !poll.automatic && !confirm("Заменить ручной список составом команды?")) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/matches/" + match.id + "/motm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          sync
            ? { sync: true }
            : { candidates: (draft ?? poll?.candidates.join(",") ?? "").split(/[,\n]/) },
        ),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error);
      setDraft(undefined);
      await onReload();
      notify("ok", data.message ?? "Ручной список сохранён");
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "Не удалось обновить список");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="rounded-2xl border border-amber-400/20 bg-black/30 p-4 space-y-3 text-sm">
      <h4 className="flex items-center gap-2 text-amber-300 font-bold">
        <Trophy size={18} />
        Игрок матча · MVP
      </h4>
      <p className="text-zinc-300 text-xs leading-relaxed">
        {locked
          ? "Голосов " + poll.votesCount + " · Список зафиксирован"
          : poll && !poll.automatic
            ? "Ручной список · Автообновление выключено"
            : poll?.ready
              ? "Итоговый состав подтверждён"
              : match.status === "finished"
                ? "Ждём итоговый состав и данные о заменах"
                : poll
                  ? "Предварительный состав · Учтём замены после матча"
                  : "За 75 минут до игры начнём проверять состав. После матча добавим тех, кто вышел на замену."}
      </p>
      {poll && (
        <details>
          <summary className="cursor-pointer font-bold">
            Игроки команды · {poll.candidates.length}
          </summary>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2 text-zinc-300">
            {poll.candidates.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </details>
      )}
      {!locked && (
        <>
          <button
            type="button"
            className="flex items-center justify-center gap-2 rounded-xl bg-amber-400 text-black font-bold w-full py-3 disabled:opacity-60"
            disabled={busy}
            onClick={() => save(true)}
          >
            <RefreshCw size={16} className={busy ? "animate-spin" : ""} />
            {poll ? "Сверить состав" : "Загрузить состав"}
          </button>
          <details>
            <summary className="cursor-pointer text-zinc-300">Указать вручную</summary>
            <p className="my-2 text-xs text-zinc-400">
              Сохранение отключит автообновление. После первого голоса изменить список нельзя.
            </p>
            <textarea
              aria-label="Игроки через запятую"
              placeholder="Игроки через запятую"
              rows={4}
              className="block w-full rounded-xl bg-white/10 p-3 text-base"
              value={draft ?? poll?.candidates.join(", ") ?? ""}
              onChange={(e) => setDraft(e.target.value)}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => save(false)}
              className="mt-2 rounded-xl bg-white/10 px-4 py-2 font-bold"
            >
              Сохранить список
            </button>
          </details>
        </>
      )}
    </section>
  );
}
