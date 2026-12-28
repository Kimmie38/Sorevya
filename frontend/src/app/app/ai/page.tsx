import type { Metadata } from "next";
import { ExploreTabs } from "@/components/app/Explore";
import { SorevyaAI } from "@/components/app/SorevyaAI";

export const metadata: Metadata = { title: "Sorevya AI" };

export default function Page() {
  return (
    <>
      <ExploreTabs />
      <SorevyaAI />
    </>
  );
}
