import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";

export default function PrivacyPage() {
  return (
    <div className="min-h-dvh bg-[#0a0b0e] text-[#f4f6fa] px-5 py-8">
      <div className="mx-auto max-w-xl space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          На главную
        </Link>

        <div className="rounded-3xl border border-white/10 bg-[#13161d] p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#da291c]/15 text-[#ff453a]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold">
                Политика конфиденциальности
              </h1>
              <p className="text-xs text-zinc-400">Tifo Score · Последнее обновление: декабрь 2026</p>
            </div>
          </div>

          <div className="space-y-3 text-xs leading-relaxed text-zinc-300">
            <section className="space-y-1">
              <h2 className="text-sm font-bold text-white">1. Какие данные мы собираем</h2>
              <p>
                При регистрации на платформе вы указываете имя и фамилию, номер
                телефона и пароль. По желанию в профиле можно указать дату рождения
                для получения праздничных бонусов.
              </p>
            </section>

            <section className="space-y-1">
              <h2 className="text-sm font-bold text-white">2. Зачем они нужны</h2>
              <p>
                Данные используются исключительно для выпуска вашей карты участника
                с QR-кодом, учёта посещений просмотров матчей, прогнозов, квизов,
                рейтинга, выдачи подарков и активации VIP-подписки.
              </p>
            </section>

            <section className="space-y-1">
              <h2 className="text-sm font-bold text-white">3. Как мы защищаем данные</h2>
              <p>
                Пароли хранятся только в виде криптографического хеша (scrypt),
                сессии — в зашифрованных HttpOnly-cookie. В публичном рейтинге
                ваше имя отображается в сокращённом виде («Имя Ф.»), а номер
                телефона и номер карты скрыты от других участников.
              </p>
            </section>

            <section className="space-y-1">
              <h2 className="text-sm font-bold text-white">4. Партнёры и передача данных</h2>
              <p>
                Мы не продаём и не передаём ваш номер телефона третьим лицам.
                Партнёры клуба при проверке VIP-статуса видят только подтверждение
                подписки и сокращённое имя.
              </p>
            </section>

            <section className="space-y-1">
              <h2 className="text-sm font-bold text-white">5. Удаление аккаунта</h2>
              <p>
                Вы можете в любой момент запросить полное удаление вашего аккаунта и
                всех связанных данных у администратора сообщества.
              </p>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
