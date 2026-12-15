import type { Metadata } from "next";
import { VerifyAge } from "./VerifyAge";

export const metadata: Metadata = { title: "Age check" };

export default function Page() {
  return <VerifyAge />;
}
