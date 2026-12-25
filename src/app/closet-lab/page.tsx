import { notFound } from "next/navigation";
import { ClosetLab } from "@/three/closet/lab";
/** Development only: the furniture's test bench. */
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <ClosetLab />;
}
