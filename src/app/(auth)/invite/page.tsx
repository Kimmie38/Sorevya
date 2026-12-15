import type { Metadata } from "next";
import { AcceptInvite } from "./AcceptInvite";

export const metadata: Metadata = { title: "You're invited" };

export default function Page() {
  return <AcceptInvite />;
}
