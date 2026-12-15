import type { Metadata } from "next";
import { AuthFlip } from "@/components/auth/AuthFlip";

export const metadata: Metadata = { title: "Join free" };

export default function RegisterPage() {
  return <AuthFlip initial="register" />;
}
