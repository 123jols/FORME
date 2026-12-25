import { notFound } from "next/navigation";
import { StageLab } from "@/components/stage/lab";
/** Development only: the 3D engineer's test bench. The shell's own stage never mounts on this route. */
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <StageLab />;
}
