const hosts = new Set([
  "2gis.kz",
  "www.2gis.kz",
  "2gis.ru",
  "www.2gis.ru",
  "2gis.com",
  "go.2gis.com",
  "go.2gis.kz",
]);

export function validMapLink(input: string): boolean {
  if (input.length > 2048 || /[\r\n]/.test(input)) return false;
  try {
    const url = new URL(input);
    return (
      url.protocol === "https:" &&
      hosts.has(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.port &&
      url.pathname.length > 1
    );
  } catch {
    return false;
  }
}

export function venueLink(location: string, link?: string | null) {
  return link && validMapLink(link)
    ? link
    : "https://2gis.kz/almaty/search/" + encodeURIComponent(location.trim());
}

export const invalidMapLink = "Вставьте ссылку из 2ГИС через «Поделиться» или оставьте поле пустым.";
