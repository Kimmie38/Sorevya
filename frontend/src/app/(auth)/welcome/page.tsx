import type { Metadata } from "next";
import { Welcome } from "./Welcome";

export const metadata: Metadata = { title: "Welcome to Sorevya" };

export default function Page() {
  return <Welcome />;
}
