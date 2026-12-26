import type { Metadata } from "next";
import { Rack } from "@/components/rack/Rack";
export const metadata: Metadata = { title: "Wardrobe" };
export default function Page() { return <Rack />; }
