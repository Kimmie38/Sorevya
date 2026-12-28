import type { Metadata } from "next";
import { Suspense } from "react";
import { Communities } from "@/components/app/Communities";

export const metadata: Metadata = { title: "Communities" };

export default function Page() {
  return (
    <Suspense>
      <Communities />
    </Suspense>
  );
}
