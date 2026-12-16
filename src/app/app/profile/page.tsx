import type { Metadata } from "next";
import { MyProfile } from "@/components/app/MyProfile";

export const metadata: Metadata = { title: "My profile" };

export default function Page() {
  return <MyProfile />;
}
