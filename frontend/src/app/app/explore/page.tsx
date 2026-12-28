import type { Metadata } from "next";
import { Suspense } from "react";
import { ExploreHub } from "@/components/app/Explore";

export const metadata: Metadata = { title: "Explore" };

export default function Page() {
  return (
    <Suspense>
      <ExploreHub />
    </Suspense>
  );
}
