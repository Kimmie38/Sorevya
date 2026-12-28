import type { Metadata } from "next";
import { JoinShared } from "./JoinShared";

export const metadata: Metadata = { title: "Join a shared profile" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <JoinShared token={token} />;
}
