import type { SketchPiece, SketchShape } from "./sketch";

const SHAPES: Record<SketchShape, string[]> = {
  shoes: ["M88 372 q2 -14 20 -14 h26 v22 h-50 q-1 -5 4 -8z", "M212 372 q-2 -14 -20 -14 h-26 v22 h50 q1 -5 -4 -8z"],
  trousers: ["M104 176 h92 l16 190 h-52 l-10 -132 l-10 132 h-52z"],
  shorts: ["M104 176 h92 l12 98 h-50 l-8 -44 l-8 44 h-50z"],
  skirt: ["M108 176 h84 l24 118 h-132z"],
  short: ["M124 48 q26 16 52 0 l30 12 l28 58 l-30 14 l-8 -16 v78 h-92 v-78 l-8 16 l-30 -14 l28 -58z"],
  long: ["M124 48 q26 16 52 0 l30 12 l34 128 l-26 8 l-18 -66 v66 h-92 v-66 l-18 66 l-26 -8 l34 -128z"],
  under: ["M124 48 q26 16 52 0 l20 14 v124 h-92 v-124z"],
  jacket: ["M122 44 l-28 14 l-38 132 l30 10 l12 -44 v48 h34 l4 -120z", "M178 44 l28 14 l38 132 l-30 10 l-12 -44 v48 h-34 l-4 -120z"],
};
/** A flat drawing for a look that has no studio picture. The outline keeps pale clothes visible on pale paper. */
export function LookSketch({ pieces, className = "" }: { pieces: SketchPiece[]; className?: string }) {
  return (
    <span aria-hidden data-testid="look-sketch" className={`block bg-sunk ${className}`}>
      <svg viewBox="0 0 300 400" className="size-full" stroke="var(--line-strong)" strokeWidth="1" strokeLinejoin="round">
        {pieces.map((p) => SHAPES[p.shape].map((d) => <path key={p.id + d} d={d} fill={p.hex} vectorEffect="non-scaling-stroke" />))}
      </svg>
    </span>
  );
}
