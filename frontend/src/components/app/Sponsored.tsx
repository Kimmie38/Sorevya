"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, DEMO } from "@/lib/api/client";
import type { Member } from "@/lib/mock/data";
import { listBoard, type Listing } from "@/lib/platform/board";
import { BadgeCheck, MapPin, Megaphone } from "../icons";
import { useAppData } from "./AppData";
import { MemberArt } from "./MemberArt";

/**
 * In-app ad slot: a sponsored member or a sponsored Board ad, always labelled "Sponsored".
 * Only people and ads from the viewer's own country (the API filters this).
 */
export function SponsoredSlot({ onOpenMember }: { onOpenMember: (m: Member) => void }) {
  const { members, loadMembers } = useAppData();
  const [member, setMember] = useState<Member | null>(null);
  const [ad, setAd] = useState<Listing | null>(null);

  useEffect(() => {
    let stop = false;
    if (DEMO) {
      setMember(members.find((m) => m.sponsored) ?? null);
      listBoard({ area: "services" }).then((l) => !stop && setAd(l.find((x) => x.sponsored && !x.mine) ?? null));
    } else {
      loadMembers("/api/sponsored", "members").then((l) => !stop && setMember(l[0] ?? null), () => {});
      api<{ listings: { id: string; area: string; title: string; city: string | null; authorName: string; category: string; mode: string }[] }>("/api/sponsored")
        .then((r) => {
          const l = r.listings[0];
          if (!stop && l)
            setAd({ ...(l as unknown as Listing), body: "", priceText: null, sponsored: true, author: { id: "", name: l.authorName, age: 0, verified: true, photoUrl: null } });
        })
        .catch(() => {});
    }
    return () => {
      stop = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (member)
    return (
      <button type="button" onClick={() => onOpenMember(member)} className="flex w-full animate-fade-up items-center gap-4 rounded-[1.75rem] border border-gold-300/35 bg-gradient-to-br from-gold-300/[0.08] to-plum-900 p-4 text-left">
        <span className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl">
          <MemberArt seed={member.art[0]} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-gold-300">Sponsored</span>
          <span className="mt-0.5 flex items-center gap-1 font-display text-lg font-semibold text-cream-50">
            {member.shared?.name ?? `${member.name}, ${member.age}`} {member.verified && <BadgeCheck size={16} className="text-gold-300" />}
          </span>
          <span className="flex items-center gap-1 text-xs text-cream-300">
            <MapPin size={12} /> {member.city} · {member.interests.slice(0, 2).join(" · ")}
          </span>
        </span>
      </button>
    );
  if (ad)
    return (
      <Link href={`/app/board${ad.area === "casual" ? "?area=casual" : ""}`} className="flex animate-fade-up items-center gap-4 rounded-[1.75rem] border border-gold-300/35 bg-gradient-to-br from-gold-300/[0.08] to-plum-900 p-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gold-300/15 text-gold-300">
          <Megaphone size={24} />
        </span>
        <span className="min-w-0">
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-gold-300">Sponsored ad</span>
          <span className="block truncate font-semibold text-cream-50">{ad.title}</span>
          <span className="block truncate text-xs text-cream-300">
            {ad.category}
            {ad.city ? ` · ${ad.city}` : ""} · by {ad.author.name}
          </span>
        </span>
      </Link>
    );
  return null;
}
