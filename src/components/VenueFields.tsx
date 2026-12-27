"use client";

import { ExternalLink, MapPin } from "lucide-react";
import { useState } from "react";
import { validMapLink, venueLink, invalidMapLink } from "@/lib/venue";

type Venue = { location: string; mapUrl: string };

export function VenueFields({ value, onChange }: { value: Venue; onChange: (next: Venue) => void }) {
  const link = value.mapUrl.trim();
  const valid = !link || validMapLink(link);
  const field =
    "mt-1 w-full min-w-0 rounded-xl border border-white/10 bg-[#13161d] px-3 py-2.5 text-sm text-white";
  return (
    <div className="venue-fields min-w-0 space-y-3 sm:col-span-2">
      <label className="block text-xs font-semibold text-zinc-300">
        Название и адрес
        <textarea
          rows={2}
          className={field + " resize-y font-normal"}
          maxLength={140}
          required
          placeholder="Бар, город, улица и дом"
          value={value.location}
          onChange={(e) => onChange({ ...value, location: e.target.value })}
        />
      </label>
      <label className="block text-xs font-semibold text-zinc-300">
        Ссылка 2ГИС
        <textarea
          rows={3}
          inputMode="url"
          spellCheck={false}
          className={field + " resize-y break-all font-normal"}
          maxLength={2048}
          placeholder="https://2gis.kz/…"
          autoCapitalize="none"
          aria-invalid={!valid}
          value={value.mapUrl}
          onChange={(e) => onChange({ ...value, mapUrl: e.target.value })}
        />
      </label>
      {valid ? (
        <>
          <p className="text-xs leading-relaxed text-zinc-400">
            В 2ГИС нажмите «Поделиться» → «Скопировать ссылку». Без ссылки карта откроет поиск по адресу.
          </p>
          {(link || value.location.trim()) && (
            <a
              href={venueLink(value.location, link)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 py-1 text-sm font-bold text-orange-400"
            >
              Проверить в 2ГИС <ExternalLink size={15} />
            </a>
          )}
        </>
      ) : (
        <p role="alert" className="text-xs text-red-300">
          {invalidMapLink}
        </p>
      )}
    </div>
  );
}

export function VenueEditor({
  match,
  onSaved,
  notify,
}: {
  match: { id: number; location: string; map_url?: string | null };
  onSaved: () => Promise<void>;
  notify: (kind: "ok" | "err", message: string) => void;
}) {
  const [draft, setDraft] = useState({ location: match.location, mapUrl: match.map_url ?? "" });
  const [saving, setSaving] = useState(false);
  const stale =
    draft.location.trim() !== match.location && match.map_url && draft.mapUrl.trim() === match.map_url;
  async function save() {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/matches/" + match.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        notify("err", data.error || "Не удалось сохранить место просмотра");
        return;
      }
      notify("ok", "Место просмотра сохранено");
      await onSaved();
    } catch {
      notify("err", "Проверьте соединение и обновите страницу");
    } finally {
      setSaving(false);
    }
  }
  return (
    <fieldset
      disabled={saving}
      className="venue-editor min-w-0 space-y-3 rounded-2xl border border-white/10 bg-[#0b0d12] p-3.5"
    >
      <div className="flex items-center gap-2 text-sm font-bold text-white">
        <MapPin size={17} className="text-orange-400" />
        Место просмотра
      </div>
      <VenueFields value={draft} onChange={setDraft} />
      {stale && (
        <p className="text-xs text-amber-300">
          Адрес изменился, а ссылка осталась прежней. Проверьте точку на карте.
        </p>
      )}
      <button
        type="button"
        className="w-full rounded-xl bg-orange-500 px-3 py-3 text-sm font-bold text-black disabled:opacity-50"
        disabled={
          !draft.location.trim() || (!!draft.mapUrl.trim() && !validMapLink(draft.mapUrl.trim()))
        }
        onClick={save}
      >
        {saving ? "Сохраняем…" : "Сохранить место"}
      </button>
    </fieldset>
  );
}
