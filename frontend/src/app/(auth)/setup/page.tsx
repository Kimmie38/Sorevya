import type { Metadata } from "next";
import { Suspense } from "react";
import { Setup } from "./Setup";

export const metadata: Metadata = { title: "Set up your account" };

export default function Page() {
  return (
    <Suspense>
      <Setup />
    </Suspense>
  );
}
