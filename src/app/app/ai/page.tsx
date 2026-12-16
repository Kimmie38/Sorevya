import type { Metadata } from "next";
import { SorevyaAI } from "@/components/app/SorevyaAI";

export const metadata: Metadata = { title: "Sorevya AI" };

export default function Page() {
  return <SorevyaAI />;
}
