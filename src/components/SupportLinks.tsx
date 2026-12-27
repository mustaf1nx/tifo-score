"use client";

import { Instagram, Music2, Mail, MessageCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { supportLink } from "@/lib/support";

export function SupportLinks({ contact }: { contact?: ReturnType<typeof supportLink> }) {
  const [publicLink, setPublicLink] = useState<ReturnType<typeof supportLink>>(null);
  useEffect(() => {
    if (contact !== undefined) return;
    const controller = new AbortController();
    fetch("/api/support", {signal: controller.signal})
      .then(r => r.ok ? r.json() : null)
      .then(setPublicLink)
      .catch(() => {});
    return () => controller.abort();
  }, [contact]);
  const link = contact === undefined ? publicLink : contact;
  return (
    <div className="space-y-2 text-sm">
      {link && (
        <a className="flex items-center justify-center gap-2 rounded-2xl bg-[#ff601f] p-3 font-bold text-black"
           href={link.href} target="_blank" rel="noopener noreferrer">
          <MessageCircle size={18}/> Написать в {link.name} ↗
        </a>
      )}
      <a className="flex items-center gap-2 rounded-2xl bg-white px-3 py-3 font-semibold text-black break-all"
         href="mailto:marketing@tifo-score.com">
        <Mail size={18} className="shrink-0"/> marketing@tifo-score.com
      </a>
      <div className="flex flex-wrap gap-2 pt-1">
        <a className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-black/5 px-2 py-3 font-semibold text-black"
           href="https://www.instagram.com/tifo.score/" target="_blank" rel="noopener noreferrer">
          <Instagram size={17}/> Instagram
        </a>
        <a className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-black/5 px-2 py-3 font-semibold text-black"
           href="https://www.tiktok.com/@tifo.score" target="_blank" rel="noopener noreferrer">
          <Music2 size={17}/> TikTok
        </a>
      </div>
    </div>
  );
}
