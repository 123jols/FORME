"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { useAccount } from "@/lib/sync";

const line = "underline underline-offset-4";
/** Shows its children once sharing can work, and otherwise says what is missing. */
export function ShareGate({ children }: { children: ReactNode }) {
  const { status, question } = useAccount();
  if (status !== "signed-in") return <p className="text-ink-soft">{status === "unavailable" ? "Links and posts are not set up on this server. You can still export a picture of the look from the studio." : status === "guest" ? <>Links and posts need an account. <Link href="/profile" className={line}>Sign in on your profile</Link></> : "The server cannot be reached right now."}</p>;
  if (question) return <p className="text-ink-soft">First decide on your <Link href="/profile" className={line}>profile</Link> what happens to the work in this browser.</p>;
  return children;
}
