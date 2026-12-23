/**
 * Utility functions for Retinal Field-of-View (FOV) masking and Explainable AI Heatmap rendering.
 * Guarantees zero heatmap opacity outside the circular retinal boundary.
 */

export interface RetinalCircle {
  cx: number;
  cy: number;
  r: number;
}

export interface RetinalFovMaskResult {
  mask: Uint8Array; // 1 = inside retina, 0 = outside retina (background / corners)
  width: number;
  height: number;
  circle: RetinalCircle;
}

/**
 * Computes a binary Retinal Field-of-View (FOV) mask from RGBA pixel data.
 * Identifies the circular retinal fundus aperture and marks black border/corner pixels as 0.
 */
export function computeRetinalFovMask(
  pixels: Uint8ClampedArray | number[],
  width: number,
  height: number
): RetinalFovMaskResult {
  const mask = new Uint8Array(width * height);
  if (width <= 0 || height <= 0 || pixels.length < width * height * 4) {
    return {
      mask,
      width,
      height,
      circle: { cx: width / 2, cy: height / 2, r: Math.min(width, height) / 2 },
    };
  }

  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;
  let count = 0;

  // Pass 1: Find foreground tissue bounding box (luminance > 14)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = pixels[idx];
      const g = pixels[idx + 1];
      const b = pixels[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      if (lum > 14) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        count++;
      }
    }
  }

  // Determine circular fundus disc geometry
  const cx = count > 50 ? (minX + maxX) / 2 : width / 2;
  const cy = count > 50 ? (minY + maxY) / 2 : height / 2;
  const rx = count > 50 ? (maxX - minX) / 2 : width * 0.46;
  const ry = count > 50 ? (maxY - minY) / 2 : height * 0.46;
  // Inset slightly by 1.5% to exclude edge optical artifacts
  const radius = Math.max(10, Math.min(rx, ry) * 0.985);

  // Pass 2: Mark valid retinal pixels (must be inside circular aperture AND have foreground luminance)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pIdx = y * width + x;
      const cIdx = pIdx * 4;
      const dist = Math.hypot(x - cx, y - cy);
      const lum = 0.299 * pixels[cIdx] + 0.587 * pixels[cIdx + 1] + 0.114 * pixels[cIdx + 2];

      if (dist <= radius && lum > 10) {
        mask[pIdx] = 1;
      } else {
        mask[pIdx] = 0;
      }
    }
  }

  return {
    mask,
    width,
    height,
    circle: { cx, cy, r: radius },
  };
}

/**
 * Applies the retinal FOV mask to RGBA canvas image data in place.
 * Sets the alpha channel to 0 for every pixel outside the retinal mask,
 * guaranteeing zero heatmap opacity on the black background and corners.
 */
export function applyRetinalMaskToPixels(
  data: Uint8ClampedArray,
  mask: Uint8Array
): void {
  const total = mask.length;
  for (let i = 0; i < total; i++) {
    if (mask[i] === 0) {
      data[i * 4 + 3] = 0; // Alpha = 0 (100% transparent)
    }
  }
}

/**
 * Checks whether a percentage coordinate (0-100%) falls inside the retinal mask.
 */
export function isCoordinateInsideRetina(
  xPct: number,
  yPct: number,
  maskResult: RetinalFovMaskResult
): boolean {
  const { mask, width, height, circle } = maskResult;
  if (width <= 0 || height <= 0) return false;

  const px = (xPct / 100) * width;
  const py = (yPct / 100) * height;

  // Fast circular check first
  const dist = Math.hypot(px - circle.cx, py - circle.cy);
  if (dist > circle.r) return false;

  // Grid pixel check
  const ix = Math.min(width - 1, Math.max(0, Math.round(px)));
  const iy = Math.min(height - 1, Math.max(0, Math.round(py)));
  return mask[iy * width + ix] === 1;
}
