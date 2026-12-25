import type { Metadata } from "next";
import { Suspense } from "react";
import { Shared } from "@/components/discover/Shared";
export const metadata: Metadata = { title: "Shared with you", robots: { index: false, follow: false }, referrer: "no-referrer" };
async function Link({ params }: PageProps<"/s/[token]">) { return <Shared token={(await params).token} />; }
export default function Page(props: PageProps<"/s/[token]">) { return <Suspense fallback={null}><Link {...props} /></Suspense>; }
