"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { isStaff } from "@/lib/auth/session";
import { useSession } from "@/lib/auth/useSession";

/** Joining steps that only make sense for members. Staff accounts skip all of them. */
const MEMBER_STEPS = /^\/(verify-email|verify-age|setup|welcome|join)(\/|$)/;

/** Sends signed-in staff to the admin area instead of the email check, age check or set-up screens. */
export function MembersOnly({ children }: { children: ReactNode }) {
  const router = useRouter();
  const away = isStaff(useSession()) && MEMBER_STEPS.test(usePathname() ?? "");
  useEffect(() => {
    if (away) router.replace("/admin");
  }, [away, router]);
  return away ? null : children;
}
