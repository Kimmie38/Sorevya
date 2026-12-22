import type { Metadata } from "next";
import { Onboarding } from "./Onboarding";

export const metadata: Metadata = { title: "Set up your profile" };

export default function Page() {
  return <Onboarding />;
}
