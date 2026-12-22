import type { Metadata } from "next";
import { AdminConsole } from "@/components/admin/AdminConsole";

export const metadata: Metadata = { title: "Safety console" };

export default function Page() {
  return <AdminConsole />;
}
