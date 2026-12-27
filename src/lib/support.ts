// The existing public support_telegram setting also accepts a WhatsApp number.
export function supportLink(raw: string) {
  const contact = raw.trim();
  const telegram = contact.match(/^(?:@|https:\/\/t\.me\/)?([a-z][a-z0-9_]{4,31})\/?$/i);
  if (telegram) return { name: "Telegram", href: "https://t.me/" + telegram[1] };
  const phone = contact.replace(/^https:\/\/wa\.me\//i, "").replace(/[\s()-]/g, "");
  if (/^\+?[1-9]\d{7,14}$/.test(phone)) {
    return { name: "WhatsApp", href: "https://wa.me/" + phone.replace(/^\+/, "") };
  }
  return null;
}
