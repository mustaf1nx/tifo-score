"use client";
import { useState, useRef, useEffect } from "react";
import { ImagePlus, Upload, Check, X } from "lucide-react";
import { notifyImages } from "@/lib/useRewardImages";

type Props = {
  kind: import("@/lib/rewardImages").ImageKind;
  fallback?: string;
  name: string;
  id?: number;
  url?: string;
  onSaved?: () => Promise<void>;
  onChoose?: (file: File | null) => void;
  disabled?: boolean;
};
export function RewardImageControl({
  kind,
  name,
  id,
  url,
  fallback,
  onSaved,
  onChoose,
  disabled,
}: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const logo = kind === "partner" || kind === "club";
  const background = kind.endsWith("-bg");
  const label = kind === "club" ? "Аватар" : logo ? "Логотип" : background ? "Фон" : "Фото";
  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const src = URL.createObjectURL(file);
    setPreview(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  function choose(next: File | null) {
    setError("");
    if (
      next &&
      (!["image/jpeg", "image/png", "image/webp"].includes(next.type) ||
        next.size > 10485760 ||
        !next.size)
    ) {
      setError("Выберите JPG, PNG или WebP до 10 МБ");
      next = null;
    }
    setFile(next);
    onChoose?.(next);
  }
  async function save() {
    if (
      !file &&
      !confirm(
        kind === "club"
          ? "Убрать аватар и вернуть аббревиатуру клуба?"
          : background
            ? "Убрать этот фон и вернуть исходное оформление?"
            : logo
              ? "Убрать логотип со всех предложений этого партнёра?"
              : "Убрать фото и вернуть стандартное оформление?",
      )
    )
      return;
    setSaving(true);
    setError("");
    try {
      const body = new FormData();
      if (file) body.set("image", file);
      const res = await fetch("/api/admin/reward-images/" + kind + "/" + id, {
        method: file ? "PUT" : "DELETE",
        body: file ? body : undefined,
      });
      if (!res.ok) {
        setError((await res.json()).error || "Не удалось сохранить");
        return;
      }
      choose(null);
      notifyImages();
      await onSaved?.();
    } catch {
      setError("Проверьте соединение и обновите страницу");
    } finally {
      setSaving(false);
    }
  }
  const busy = disabled || saving;
  const source = preview || url || fallback;
  return (
    <div className="reward-editor">
      <input
        hidden
        id={kind === "club" ? "club-avatar-" + id : undefined}
        ref={input}
        type="file"
        aria-label={label + " · " + name}
        accept="image/jpeg,image/png,image/webp"
        disabled={busy}
        onChange={(e) => {
          choose(e.target.files?.[0] ?? null);
          e.target.value = "";
        }}
      />
      <button
        className="reward-preview"
        data-background={background}
        data-logo={logo && !!source}
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        aria-label={"Выбрать изображение · " + name}
      >
        {source ? (
          <img
            src={source}
            loading={file ? "eager" : "lazy"}
            alt={label + " · " + name}
            onError={() => {
              if (file) {
                choose(null);
                setError("Этот файл не удалось открыть");
              }
            }}
          />
        ) : (
          <ImagePlus size={22} />
        )}
      </button>
      <div>
        <div className="reward-tools">
          <button type="button" disabled={busy} onClick={() => input.current?.click()}>
            <Upload size={14} />
            {file || url
              ? "Заменить"
              : background
                ? "Загрузить фон"
                : logo
                  ? kind === "club" ? "Загрузить аватар" : "Загрузить логотип"
                  : "Загрузить фото"}
          </button>
          {file && id && (
            <button type="button" className="publish" onClick={save} disabled={busy}>
              <Check size={14} />
              {saving ? "Сохраняем…" : "Сохранить"}
            </button>
          )}
          {file ? (
            <button type="button" onClick={() => choose(null)} disabled={busy}>
              <X size={14} />
              Отмена
            </button>
          ) : (
            url && (
              <button type="button" disabled={busy} onClick={save}>
                Убрать
              </button>
            )
          )}
        </div>
        {error ? (
          <p role="alert">{error}</p>
        ) : file ? (
          <small>{id ? "Проверьте, как выглядит изображение" : "Сохранится при добавлении"}</small>
        ) : !id ? (
          <small>JPG, PNG, WebP · до 10 МБ</small>
        ) : null}
      </div>
    </div>
  );
}
