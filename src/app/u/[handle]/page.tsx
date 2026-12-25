import type { Metadata } from "next";
import { Suspense } from "react";
import { PublicPerson } from "@/components/discover/PublicPerson";
export const metadata: Metadata = { title: "Profile", robots: { index: false } };
async function Person({ params }: PageProps<"/u/[handle]">) { const { handle } = await params; return <PublicPerson key={handle} handle={handle} />; }
export default function Page(props: PageProps<"/u/[handle]">) { return <Suspense fallback={null}><Person {...props} /></Suspense>; }
