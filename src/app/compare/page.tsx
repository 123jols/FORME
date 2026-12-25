import type { Metadata } from "next";
import { Compare } from "@/components/studio/Compare";
export const metadata: Metadata = { title: "Compare" };
export default function Page() { return <Compare />; }
