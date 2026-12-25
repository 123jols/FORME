import type { Metadata } from "next";
import { ToStudio } from "@/components/shell/ToStudio";
export const metadata: Metadata = { title: "Studio" };
export default function Page() { return <ToStudio />; }
