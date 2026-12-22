import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminSection } from "@/components/admin/AdminConsole";
import { SECTIONS } from "@/lib/admin/sections";

type Props = { params: Promise<{ section?: string[] }> };

const find = async ({ params }: Props) => {
  const path = (await params).section ?? [];
  return SECTIONS.find((s) => s.id === (path[0] ?? "overview") && path.length <= 1 && path[0] !== "overview");
};

export const dynamicParams = false; // any other address is a 404
export const generateStaticParams = () => SECTIONS.map((s) => ({ section: s.id === "overview" ? [] : [s.id] }));

export async function generateMetadata(props: Props): Promise<Metadata> {
  const s = await find(props);
  return { title: s ? `${s.label} · Admin` : "Admin" };
}

export default async function Page(props: Props) {
  const s = await find(props);
  if (!s) notFound();
  return <AdminSection id={s.id} />;
}
