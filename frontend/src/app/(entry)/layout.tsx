import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AuthStage } from "@/components/auth/AuthStage";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function EntryLayout({ children }: { children: ReactNode }) {
  return <AuthStage>{children}</AuthStage>;
}
