import type { Metadata } from "next";
import { Suspense } from "react";
import { Welcome } from "@/components/welcome/Welcome";
export const metadata: Metadata = { title: "Welcome" };
export default function Page() { return <Suspense fallback={null}><Welcome /></Suspense>; }
