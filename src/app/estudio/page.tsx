import type { Metadata } from "next";
import { EstudioApp } from "@/components/estudio/EstudioApp";

export const metadata: Metadata = { title: "Estúdio Viral" };

export default function EstudioPage() {
  return <EstudioApp />;
}
