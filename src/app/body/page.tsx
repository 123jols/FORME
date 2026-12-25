import type { Metadata } from "next";
import { BodyStudio } from "@/components/studio/BodyStudio";
export const metadata: Metadata = { title: "Body studio" };
export default function Page() { return <BodyStudio />; }
