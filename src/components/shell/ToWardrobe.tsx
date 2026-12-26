"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Older addresses of the wardrobe lead there with what they asked for, such as ?save= or ?test=1. */
export function ToWardrobe() {
  const router = useRouter();
  useEffect(() => { router.replace(`/wardrobe${location.search}`); }, [router]);
  return <main aria-busy><h1 className="sr-only">Opening your wardrobe</h1></main>;
}
