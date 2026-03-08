/**
 * WaveRenderer — renders a WaveSimulation height field onto a <canvas> element.
 *
 * Rendering pipeline per pixel:
 *   1. Sample height h and compute surface gradient (∂h/∂x, ∂h/∂y) via central differences.
 *   2. Derive surface normal  n = normalize(−k·∂h/∂x, −k·∂h/∂y, 1).
 *   3. Apply Blinn-Phong shading (ambient + diffuse + specular) with a fixed directional light.
 *   4. Map height → base water colour (dark navy for troughs, cyan-white for crests).
 *   5. Write lit colour into a Uint32Array-aliased ImageData buffer for bulk pixel transfer.
 *
 * Each grid cell occupies `scale × scale` screen pixels.
 */
export class WaveRenderer {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {WaveSimulation}    sim
   * @param {object}            [opts]
   * @param {number}            [opts.scale=2]          - screen pixels per grid cell
   * @param {number}            [opts.normalStrength=0.015] - height → normal exaggeration
   * @param {number}            [opts.specularPow=40]   - Blinn-Phong shininess exponent
   */
  constructor(canvas, sim, { scale = 2, normalStrength = 0.015, specularPow = 40 } = {}) {
    this.canvas         = canvas;
    this.sim            = sim;
    this.scale          = scale;
    this.normalStrength = normalStrength;
    this.specularPow    = specularPow;

    canvas.width  = sim.cols * scale;
    canvas.height = sim.rows * scale;

    this._ctx     = canvas.getContext('2d');
    this._imgData = this._ctx.createImageData(canvas.width, canvas.height);
    this._buf32   = new Uint32Array(this._imgData.data.buffer);

    // Fixed directional light: upper-right, elevated ~35°
    // l = normalize(1, −1, 2)
    const ll = Math.hypot(1, 1, 2);
    this._lx = 1 / ll;
    this._ly = -1 / ll;
    this._lz = 2 / ll;

    // Half-vector for Blinn-Phong (viewer at zenith, so v = (0,0,1))
    // h = normalize(l + v)
    const hx = this._lx, hy = this._ly, hz = this._lz + 1;
    const hl = Math.hypot(hx, hy, hz);
    this._hx = hx / hl;
    this._hy = hy / hl;
    this._hz = hz / hl;
  }

  /** Draw the current simulation state to the canvas. */
  render() {
    const { sim, scale, normalStrength, specularPow } = this;
    const { cols, rows, heights: cur } = sim;
    const W    = this.canvas.width;
    const buf  = this._buf32;
    const lx   = this._lx, ly = this._ly, lz = this._lz;
    const hx   = this._hx, hy = this._hy, hz = this._hz;
    const k    = normalStrength;

    for (let r = 0; r < rows; r++) {
      const off  = r * cols;
      const yOff = r * scale * W;

      for (let c = 0; c < cols; c++) {
        const h = cur[off + c];

        // Surface gradient (central differences, zero at boundary)
        const dhdx = (c > 0 && c < cols - 1) ? cur[off + c + 1] - cur[off + c - 1] : 0;
        const dhdy = (r > 0 && r < rows - 1) ? cur[off + c + cols] - cur[off + c - cols] : 0;

        // Surface normal n = normalize(−k·dhdx, −k·dhdy, 1)
        const nx = -dhdx * k, ny = -dhdy * k, nz = 1.0;
        const nl = Math.hypot(nx, ny, nz);
        const nnx = nx / nl, nny = ny / nl, nnz = nz / nl;

        // Blinn-Phong shading
        const diffuse = Math.max(0, nnx * lx + nny * ly + nnz * lz);
        const specDot = Math.max(0, nnx * hx + nny * hy + nnz * hz);
        const spec    = Math.pow(specDot, specularPow) * 0.85;

        // Height → base colour (scale chosen so single-droplet peaks land at ~t=0.4,
        // leaving visible headroom for constructive interference to reach t≈0.9)
        const t = Math.max(-1, Math.min(1, h * 0.006));
        let br, bg, bb;
        if (t >= 0) {
          // Crest: deep blue → cyan → near-white
          br = Math.round(t * t * 200);
          bg = Math.round(60 + t * 185);
          bb = Math.round(195 + t * 60);
        } else {
          // Trough: mid-blue → dark navy
          br = 0;
          bg = Math.round(20 + (1 + t) * 40);
          bb = Math.round(80 + (1 + t) * 115);
        }

        // Apply lighting (ambient=0.25, diffuse strength=0.65)
        const lit  = 0.25 + 0.65 * diffuse;
        const pr   = Math.min(255, Math.round(br * lit + spec * 255));
        const pg   = Math.min(255, Math.round(bg * lit + spec * 255));
        const pb   = Math.min(255, Math.round(bb * lit + spec * 230));
        const rgba = (255 << 24) | (pb << 16) | (pg << 8) | pr; // little-endian ABGR

        // Fill scale×scale pixel block
        const xOff = c * scale;
        for (let sy = 0; sy < scale; sy++) {
          const rowStart = yOff + sy * W + xOff;
          for (let sx = 0; sx < scale; sx++) {
            buf[rowStart + sx] = rgba;
          }
        }
      }
    }

    this._ctx.putImageData(this._imgData, 0, 0);
  }
}
