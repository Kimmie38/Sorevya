import type { Metadata } from "next";
import { AuthFlip } from "@/components/auth/AuthFlip";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return <AuthFlip initial="login" />;
}
