/**
 * WaveSimulation — 2D shallow-water wave engine using leapfrog integration.
 *
 * Physics model:
 *   Discretises the wave equation  ∂²h/∂t² = c² ∇²h
 *   via the leapfrog / Verlet scheme:
 *     next[i] = tension * (N + S + E + W) - prev[i]
 *     next[i] *= damping
 *
 *   Stability condition: tension ≤ 0.5  (Courant–Friedrichs–Lewy criterion)
 *   Wave speed in grid units/step: c = sqrt(tension)
 */
export class WaveSimulation {
  /**
   * @param {number} cols   - grid width  (cells)
   * @param {number} rows   - grid height (cells)
   * @param {object} [opts]
   * @param {number} [opts.tension=0.5]   - wave propagation speed factor (0.05–0.5)
   * @param {number} [opts.damping=0.992] - energy retention per step (0–1)
   */
  constructor(cols, rows, { tension = 0.5, damping = 0.992 } = {}) {
    this.cols    = cols;
    this.rows    = rows;
    this.tension = tension;
    this.damping = damping;

    // Double-buffered height fields: cur = h(t), prev = h(t-1)
    this._cur  = new Float32Array(rows * cols);
    this._prev = new Float32Array(rows * cols);
  }

  get cols()    { return this._cols; }
  set cols(v)   { this._cols = v;    }
  get rows()    { return this._rows; }
  set rows(v)   { this._rows = v;    }

  /** Read-only view of the current height field. */
  get heights() { return this._cur; }

  /**
   * Advance the simulation by one time step.
   * Boundaries are fixed at zero (absorbing walls).
   */
  step() {
    const { _cur: cur, _prev: prev, _cols: cols, _rows: rows, tension, damping } = this;
    const next = prev; // reuse prev buffer (safe: only prev[i] is read per iteration)

    for (let r = 1; r < rows - 1; r++) {
      const off = r * cols;
      for (let c = 1; c < cols - 1; c++) {
        const i = off + c;
        const neighbours = cur[i - cols] + cur[i + cols] + cur[i - 1] + cur[i + 1];
        next[i] = (tension * neighbours - prev[i]) * damping;
      }
    }

    // Swap: next → cur, old cur → prev
    this._prev = cur;
    this._cur  = next;
  }

  /**
   * Inject a circular Gaussian impulse into the height field — simulates a
   * droplet hitting the surface.
   *
   * @param {number} row       - centre row  (may be fractional)
   * @param {number} col       - centre col  (may be fractional)
   * @param {number} radius    - influence radius in grid cells
   * @param {number} amplitude - peak displacement (positive = upward)
   */
  addDroplet(row, col, radius, amplitude) {
    const { _cur: cur, _prev: prev, _cols: cols, _rows: rows } = this;
    const r0  = Math.round(row);
    const c0  = Math.round(col);
    const rad = Math.round(radius);

    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        const d2 = dr * dr + dc * dc;
        if (d2 > rad * rad) continue;

        const r = r0 + dr, c = c0 + dc;
        if (r < 1 || r >= rows - 1 || c < 1 || c >= cols - 1) continue;

        // Cosine bell profile: smooth at centre, falls to 0 at radius edge
        const factor = Math.cos((Math.sqrt(d2) / rad) * Math.PI * 0.5);
        const i = r * cols + c;
        cur[i]  += amplitude * factor;
        prev[i] += amplitude * factor; // prime both buffers to avoid echo artefact
      }
    }
  }

  /** Zero every cell — clears all waves. */
  reset() {
    this._cur.fill(0);
    this._prev.fill(0);
  }

  /**
   * Return the height at a specific grid cell.
   * @param {number} row
   * @param {number} col
   */
  getHeight(row, col) {
    return this._cur[row * this._cols + col];
  }
}
