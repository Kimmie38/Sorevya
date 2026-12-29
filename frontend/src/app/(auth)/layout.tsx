import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { MembersOnly } from "@/components/auth/MembersOnly";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <AuthShell>
      <MembersOnly>{children}</MembersOnly>
    </AuthShell>
  );
}
