import type { Metadata } from "next";
import { Suspense } from "react";
import { Hosts } from "@/components/app/Hosts";

export const metadata: Metadata = { title: "Hosts" };

export default function Page() {
  return (
    <Suspense>
      <Hosts />
    </Suspense>
  );
}
