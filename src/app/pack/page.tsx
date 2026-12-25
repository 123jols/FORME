import type { Metadata } from "next";
import { Pack } from "@/components/planning/Pack";
export const metadata: Metadata = { title: "Pack my bag" };
export default function Page() { return <Pack />; }
