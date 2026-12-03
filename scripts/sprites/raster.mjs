// Tiny pixel-art raster: shape masks -> material IDs -> shaded RGBA.
//
// Every part is painted as a flat material mask, then lit from the top-left:
// the rim facing the light takes the light tone, the opposite rim the dark
// tone, everything else the base tone. Hard edges only, three tones per
// material, which is what keeps 30px characters readable.

export const OUTLINE = -2;

export class Raster {
  constructor(width, height, palette) {
    this.width = width;
    this.height = height;
    this.palette = palette;
    this.mat = new Int16Array(width * height).fill(-1);
    this.dim = new Float32Array(width * height).fill(1);
    this.flat = new Uint8Array(width * height);
    this.materials = Object.keys(palette).filter((name) => name !== "outline");
    this.ids = new Map(this.materials.map((name, index) => [name, index]));
    this.mask = new Uint8Array(width * height);
    this.rimMask = new Uint8Array(width * height);
  }

  material(name) {
    const id = this.ids.get(name);
    if (id === undefined) throw new Error(`unknown material: ${name}`);
    return id;
  }

  /** Bounding box of painted pixels, or null for an empty sprite. */
  bounds() {
    const { width, height, mat } = this;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const id = mat[y * width + x];
        if (id === -1) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    return maxX < 0 ? null : { minX, minY, maxX, maxY };
  }

  /** Translate every painted pixel; used to keep poses inside the frame. */
  shift(dx, dy) {
    if (!dx && !dy) return;
    const { width, height } = this;
    const count = width * height;
    const mat = new Int16Array(count).fill(-1);
    const dim = new Float32Array(count).fill(1);
    const flat = new Uint8Array(count);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const source = y * width + x;
        const id = this.mat[source];
        if (id === -1) continue;
        const tx = x + dx;
        const ty = y + dy;
        if (tx < 0 || tx >= width || ty < 0 || ty >= height) continue;
        const target = ty * width + tx;
        mat[target] = id;
        dim[target] = this.dim[source];
        flat[target] = this.flat[source];
      }
    }
    this.mat = mat;
    this.dim = dim;
    this.flat = flat;
  }

  /**
   * Paint a shape with a material. `rim` adds a 1px outline around the
   * shape that also cuts into anything painted earlier, which is what gives
   * overlapping limbs and plates their cartoon separation.
   */
  paint(name, shape, options = {}) {
    const { rim = true, dim = 1, flat = false } = options;
    const id = this.material(name);
    const { width, height, mat, mask, rimMask, dim: dimGrid, flat: flatGrid } = this;

    const [bx0, by0, bx1, by1] = shape.bounds;
    const x0 = Math.max(0, Math.floor(bx0) - 1);
    const y0 = Math.max(0, Math.floor(by0) - 1);
    const x1 = Math.min(width - 1, Math.ceil(bx1) + 1);
    const y1 = Math.min(height - 1, Math.ceil(by1) + 1);

    mask.fill(0, y0 * width + x0, y1 * width + x1 + 1);
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        if (shape.test(x + 0.5, y + 0.5)) mask[y * width + x] = 1;
      }
    }

    if (rim) {
      rimMask.fill(0, y0 * width + x0, y1 * width + x1 + 1);
      for (let y = y0; y <= y1; y += 1) {
        for (let x = x0; x <= x1; x += 1) {
          if (!mask[y * width + x]) continue;
          if (x > 0) rimMask[y * width + x - 1] = 1;
          if (x < width - 1) rimMask[y * width + x + 1] = 1;
          if (y > 0) rimMask[(y - 1) * width + x] = 1;
          if (y < height - 1) rimMask[(y + 1) * width + x] = 1;
        }
      }
      for (let y = y0; y <= y1; y += 1) {
        for (let x = x0; x <= x1; x += 1) {
          const i = y * width + x;
          if (rimMask[i] && !mask[i]) {
            mat[i] = OUTLINE;
            dimGrid[i] = Math.min(1, dim * 0.92);
            flatGrid[i] = 0;
          }
        }
      }
    }

    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const i = y * width + x;
        if (mask[i]) {
          mat[i] = id;
          dimGrid[i] = dim;
          flatGrid[i] = flat ? 1 : 0;
        }
      }
    }
  }

  /** Flatten to RGBA using the palette's three tones per material. */
  shade() {
    const { width, height, mat, dim, palette, materials, flat } = this;
    const count = width * height;
    const out = Buffer.alloc(count * 4);
    const tone = new Float32Array(count).fill(0.5);

    // Rim lighting: a pixel is lit when it has no same-material neighbour
    // toward the light (up-left) and shadowed when it has none on the
    // opposite side. One pixel wide, no ridges, works at any part size.
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = y * width + x;
        const id = mat[i];
        if (id < 0 || flat[i]) continue;
        const litNeighbour =
          x > 0 && y > 0 && mat[i - width - 1] === id;
        const shadowNeighbour =
          x < width - 1 && y < height - 1 && mat[i + width + 1] === id;
        if (!litNeighbour) tone[i] = 1;
        else if (!shadowNeighbour) tone[i] = 0;
      }
    }

    const outline = palette.outline;
    for (let i = 0; i < count; i += 1) {
      const id = mat[i];
      let rgb;
      let k = 1;
      if (id === OUTLINE) {
        rgb = outline;
      } else if (id >= 0) {
        const ramp = palette[materials[id]];
        const t = tone[i];
        rgb = t > 0.9 ? ramp.light : t < 0.1 ? ramp.dark : ramp.base;
        k = dim[i];
      } else {
        continue;
      }
      out[i * 4] = Math.min(255, Math.round(rgb[0] * k));
      out[i * 4 + 1] = Math.min(255, Math.round(rgb[1] * k));
      out[i * 4 + 2] = Math.min(255, Math.round(rgb[2] * k));
      out[i * 4 + 3] = 255;
    }
    return out;
  }
}

function bounds(points, pad) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of points) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
}

export function capsule(x0, y0, x1, y1, r0, r1 = r0) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const lengthSq = dx * dx + dy * dy || 1;
  const rmax = Math.max(r0, r1);
  return {
    bounds: [
      Math.min(x0, x1) - rmax,
      Math.min(y0, y1) - rmax,
      Math.max(x0, x1) + rmax,
      Math.max(y0, y1) + rmax,
    ],
    test(px, py) {
      let t = ((px - x0) * dx + (py - y0) * dy) / lengthSq;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cx = x0 + dx * t;
      const cy = y0 + dy * t;
      const r = r0 + (r1 - r0) * t;
      return Math.hypot(px - cx, py - cy) <= r;
    },
  };
}

export function ellipse(cx, cy, rx, ry) {
  return {
    bounds: [cx - rx, cy - ry, cx + rx, cy + ry],
    test(px, py) {
      const nx = (px - cx) / rx;
      const ny = (py - cy) / ry;
      return nx * nx + ny * ny <= 1;
    },
  };
}

export function rect(x, y, w, h) {
  return {
    bounds: [x, y, x + w, y + h],
    test: (px, py) => px >= x && px < x + w && py >= y && py < y + h,
  };
}

export function poly(points) {
  return {
    bounds: bounds(points, 0),
    test(px, py) {
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
        const a = points[i];
        const b = points[j];
        if (a.y > py !== b.y > py && px < ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x) {
          inside = !inside;
        }
      }
      return inside;
    },
  };
}

/** Rotated rectangle, clockwise-positive, centred on (cx, cy). */
export function rectRot(cx, cy, w, h, angleDeg) {
  const a = (angleDeg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const hw = w / 2;
  const hh = h / 2;
  const corners = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ].map(([x, y]) => ({ x: cx + x * c - y * s, y: cy + x * s + y * c }));
  return poly(corners);
}
