/** Thin-plate spline: the smoothest map of the plane that takes each control point to its partner. Pure. */
import type { Point } from "./template";

const bend = (r2: number) => (r2 > 1e-18 ? r2 * Math.log(r2) : 0);
/** `loose` lets points give way a little, which hides small errors of hand-placed marks. */
export function spline(from: Point[], to: Point[], loose = 1e-5): (x: number, y: number) => Point {
  const n = from.length, m = n + 3, A = Array.from({ length: m }, () => new Float64Array(m + 2));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) A[i][j] = bend((from[i][0] - from[j][0]) ** 2 + (from[i][1] - from[j][1]) ** 2);
    A[i][i] += loose;
    [1, from[i][0], from[i][1]].forEach((v, c) => { A[i][n + c] = v; A[n + c][i] = v; });
    A[i][m] = to[i][0]; A[i][m + 1] = to[i][1];
  }
  for (let c = 0; c < m; c++) {
    let p = c;
    for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    if (Math.abs(A[c][c]) < 1e-14) throw new Error("Points lie on one line");
    for (let r = 0; r < m; r++) if (r !== c) { const f = A[r][c] / A[c][c]; if (f) for (let k = c; k < m + 2; k++) A[r][k] -= f * A[c][k]; }
  }
  const wx = Float64Array.from({ length: m }, (_, i) => A[i][m] / A[i][i]), wy = Float64Array.from({ length: m }, (_, i) => A[i][m + 1] / A[i][i]);
  return (x, y) => {
    let X = wx[n] + wx[n + 1] * x + wx[n + 2] * y, Y = wy[n] + wy[n + 1] * x + wy[n + 2] * y;
    for (let i = 0; i < n; i++) { const b = bend((x - from[i][0]) ** 2 + (y - from[i][1]) ** 2); X += wx[i] * b; Y += wy[i] * b; }
    return [X, Y];
  };
}
