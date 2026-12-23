import type { Point } from "./mesh";

/** A cubic through a row of points, or a straight line through two. */
export interface SplineFit {
  degree: number;
  /** Every knot, with repeats. */
  knots: number[];
  /** Control points of the curve that meets one row of points. */
  through: (row: Point[]) => Point[];
}

/** Distance along each row at every point, from 0 to 1, averaged over rows. */
export function chordParameters(rows: Point[][]): number[] {
  const along = rows.flatMap((row) => {
    const at = row.reduce<number[]>((sums, point, i) => {
      const step = i
        ? Math.hypot(...point.map((n, axis) => n - row[i - 1][axis]))
        : 0;
      return [...sums, (sums[i - 1] ?? 0) + step];
    }, []);
    const total = at[at.length - 1];
    return total > 0 ? [at.map((n) => n / total)] : [];
  });
  return rows[0].map((_, i) =>
    i === rows[0].length - 1
      ? 1
      : along.reduce((sum, row) => sum + row[i], 0) / along.length
  );
}

/** Weight of every control point at `t`, by the Cox and de Boor recurrence. */
export function basisAt(knots: number[], degree: number, t: number): number[] {
  const last = knots.length - degree - 2;
  let span = degree;
  while (span < last && t >= knots[span + 1]) span += 1;
  let weights: number[] = knots.slice(1).map((_, i) => (i === span ? 1 : 0));
  for (let order = 1; order <= degree; order += 1)
    weights = weights.slice(1).map((_, i) => {
      const rise = knots[i + order] - knots[i];
      const fall = knots[i + order + 1] - knots[i + 1];
      return (
        (rise ? ((t - knots[i]) / rise) * weights[i] : 0) +
        (fall ? ((knots[i + order + 1] - t) / fall) * weights[i + 1] : 0)
      );
    });
  return weights;
}

/**
 * Global interpolation with averaged knots. Piegl and Tiller, The NURBS Book,
 * Eqs. 9.1 to 9.8.
 */
export function fitSpline(at: number[]): SplineFit {
  const degree = Math.min(3, at.length - 1);
  const knots = [
    ...Array<number>(degree + 1).fill(0),
    ...at
      .slice(1, at.length - degree)
      .map(
        (_, i) =>
          at.slice(i + 1, i + 1 + degree).reduce((sum, t) => sum + t, 0) /
          degree
      ),
    ...Array<number>(degree + 1).fill(1),
  ];
  const weights = at.map((t) => basisAt(knots, degree, t));
  return { degree, knots, through: (row) => solve(weights, row) };
}

/** Gaussian elimination. These matrices need no reordering. */
function solve(matrix: number[][], row: Point[]): Point[] {
  const a = matrix.map((line, i) => [...line, ...row[i]]);
  const size = a.length;
  for (let i = 0; i < size; i += 1)
    for (let below = i + 1; below < size; below += 1) {
      const share = a[below][i] / a[i][i];
      if (share)
        for (let k = i; k < size + 3; k += 1) a[below][k] -= share * a[i][k];
    }
  const found: Point[] = [];
  for (let i = size - 1; i >= 0; i -= 1)
    found[i] = [0, 1, 2].map((axis) => {
      let left = a[i][size + axis];
      for (let k = i + 1; k < size; k += 1) left -= a[i][k] * found[k][axis];
      return left / a[i][i];
    }) as Point;
  return found;
}
