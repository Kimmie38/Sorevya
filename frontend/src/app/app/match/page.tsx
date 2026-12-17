import type { Metadata } from "next";
import { Match } from "@/components/app/Match";

export const metadata: Metadata = { title: "Find your match" };

export default function Page() {
  return <Match />;
}
