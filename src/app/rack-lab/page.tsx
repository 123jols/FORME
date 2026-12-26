import type { Metadata } from "next";
import { ToWardrobe } from "@/components/shell/ToWardrobe";
export const metadata: Metadata = { title: "Wardrobe" };
export default function Page() { return <ToWardrobe />; }
