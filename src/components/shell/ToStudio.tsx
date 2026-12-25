"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** The wardrobe is the studio now. Older addresses lead there with what they asked for, such as ?save= or ?test=1. */
export function ToStudio() {
  const router = useRouter();
  useEffect(() => { router.replace(`/${location.search}`); }, [router]);
  return <main aria-busy><h1 className="sr-only">Opening your rack</h1></main>;
}
