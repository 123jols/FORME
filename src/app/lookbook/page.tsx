import type { Metadata } from "next";
import { Lookbook } from "@/components/lookbook/Lookbook";
export const metadata: Metadata = { title: "Lookbook" };
export default function Page() { return <Lookbook />; }
