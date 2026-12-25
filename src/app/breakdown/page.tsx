import type { Metadata } from "next";
import { Breakdown } from "@/components/breakdown";
export const metadata: Metadata = { title: "Outfit breakdown" };
export default function Page() { return <Breakdown />; }
