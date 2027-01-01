"use client";
import { useCallback, useEffect, useState } from "react";

type State = { expired:boolean; bot:string|null; valid:boolean; configured:boolean; linked:boolean; sent:boolean; link:string|null; report:string|null };
const url = "/api/admin/telegram/report";
export function BrightonReport() {
  const [state, set] = useState<State>();
  const [error, show] = useState("");
  const [busy, wait] = useState(false);
  const load = useCallback(async () => {
    const res = await fetch(url,{cache:"no-store"});
    if (!res.ok) throw Error();
    set(await res.json());
  },[]);
  useEffect(()=>{void load().catch(()=>show("Не удалось проверить Telegram"));},[load]);
  async function submit(action:string, token = "") {
    wait(true); show("");
    try {
      const res = await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,token})});
      if (!res.ok) show((await res.json()).error || "Ошибка подключения");
      else await load();
    } catch { show("Не удалось подключить Telegram"); }
    finally { wait(false); }
  }
  if (state?.expired && !state.report) return null;
  return <section className="rounded-2xl bg-white/5 p-4 text-sm space-y-2">
    <h3 className="font-bold">Личный отчёт · Брайтон — МЮ · 2 января</h3>
    {state && <>
      <p>{state.sent ? "Отчёт отправлен" : state.expired ? "Проверка завершена" : state.linked ? "Личный Telegram привязан" :
        state.valid ? "Подключён бот @" + state.bot : state.configured ? "Бот не ответил" : "На сервере нет токена Telegram"}</p>
      {!state.expired && !state.linked && !state.sent && <>
        {!state.link && <form className="space-y-2" onSubmit={e=>{
          e.preventDefault();
          const form=e.currentTarget;
          void submit("link",String(new FormData(form).get("token")||""));
          form.reset();
        }}>
          {!state.valid && <>
            <p>Введите токен отдельного бота от @BotFather. Он будет храниться в базе сервера до отправки или окончания проверки.</p>
            <input type="password" name="token" required autoComplete="off" aria-label="Токен бота для отчёта" placeholder="Токен от BotFather" className="rounded-lg bg-black/30 p-2 w-full"/>
          </>}
          <button className="text-orange-400 font-bold" disabled={busy}>Подключить личный Telegram</button>
        </form>}
        {state.link && <>
          <p>Ссылка на 20 минут, не пересылайте её. Нажмите «Старт» у бота и вернитесь сюда.</p>
          <a className="block text-sky-300" href={state.link} rel="noreferrer" target="_blank">Открыть @{state.bot} в Telegram</a>
          <button type="button" disabled={busy} className="text-orange-400 font-bold" onClick={()=>submit("confirm")}>Подтвердить привязку</button>
        </>}
      </>}
      {state.report && <p className="whitespace-pre-line">{state.report}</p>}
    </>}
    {error && <p role="alert" className="text-amber-300">{error}</p>}
  </section>;
}
