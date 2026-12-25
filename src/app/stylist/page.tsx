import type { Metadata } from "next";
import { Stylist } from "@/components/stylist/Stylist";
export const metadata: Metadata = { title: "Stylist" };
export default function Page() { return <Stylist />; }
