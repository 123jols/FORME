import type { Metadata } from "next";
import { Photoshoot } from "@/components/photoshoot/Photoshoot";
export const metadata: Metadata = { title: "Photoshoot" };
export default function Page() { return <Photoshoot />; }
