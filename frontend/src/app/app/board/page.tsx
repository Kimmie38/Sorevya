import type { Metadata } from "next";
import { Suspense } from "react";
import { Board } from "@/components/app/Board";

export const metadata: Metadata = { title: "Board" };

export default function Page() {
  return (
    <Suspense>
      <Board />
    </Suspense>
  );
}
