import {
  computeRetinalFovMask,
  applyRetinalMaskToPixels,
  isCoordinateInsideRetina,
  RetinalFovMaskResult,
} from '../retinalMask';
import { ScreeningService } from '../../services/screeningService';

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

console.log('================================================================');
console.log('RUNNING EXPLAINABLE AI RETINAL MASK & COORDINATE REGRESSION TESTS');
console.log('================================================================');

// ---------------------------------------------------------------------------
// TEST 1: Retinal Field-of-View Mask Creation and Corner Exclusion
// ---------------------------------------------------------------------------
function testRetinalFovMaskCreation() {
  const width = 100;
  const height = 100;
  // Create a synthetic fundus image: circular illuminated disc (radius 40 at center 50,50)
  // on a black background (RGB = 0,0,0)
  const pixels = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const dist = Math.hypot(x - 50, y - 50);
      if (dist <= 40) {
        // Retinal tissue (red-orange fundus)
        pixels[idx] = 180;     // R
        pixels[idx + 1] = 90;  // G
        pixels[idx + 2] = 40;  // B
        pixels[idx + 3] = 255; // A
      } else {
        // Black background outside fundus
        pixels[idx] = 5;
        pixels[idx + 1] = 5;
        pixels[idx + 2] = 5;
        pixels[idx + 3] = 255;
      }
    }
  }

  const result = computeRetinalFovMask(pixels, width, height);

  // Center pixel (50, 50) must be inside mask
  assert(result.mask[50 * width + 50] === 1, 'Center pixel (50,50) must have mask === 1');

  // Four corner pixels (0,0), (99,0), (0,99), (99,99) must be outside mask
  assert(result.mask[0 * width + 0] === 0, 'Top-left corner (0,0) must have mask === 0');
  assert(result.mask[0 * width + 99] === 0, 'Top-right corner (99,0) must have mask === 0');
  assert(result.mask[99 * width + 0] === 0, 'Bottom-left corner (0,99) must have mask === 0');
  assert(result.mask[99 * width + 99] === 0, 'Bottom-right corner (99,99) must have mask === 0');

  // Circular geometry detected near (50, 50, radius ~ 39-40)
  assert(Math.abs(result.circle.cx - 50) <= 2, `Circle center cx=${result.circle.cx} should be ~50`);
  assert(Math.abs(result.circle.cy - 50) <= 2, `Circle center cy=${result.circle.cy} should be ~50`);
  assert(result.circle.r >= 35 && result.circle.r <= 42, `Circle radius r=${result.circle.r} should be ~39`);

  console.log('[PASS]: Retinal FOV mask correctly computed: Center inside, all 4 corners outside.');
  return { width, height, result, pixels };
}

// ---------------------------------------------------------------------------
// TEST 2: Guarantee Zero Overlay Opacity Outside Retinal Mask
// ---------------------------------------------------------------------------
function testZeroOpacityOutsideMask() {
  const { width, height, result } = testRetinalFovMaskCreation();

  // Create mock canvas overlay data with high opacity across the entire canvas
  // including corners and outside the retina
  const overlayData = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    overlayData[i * 4] = 255;     // R (Red heatmap glow)
    overlayData[i * 4 + 1] = 50;  // G
    overlayData[i * 4 + 2] = 20;  // B
    overlayData[i * 4 + 3] = 220; // Alpha (high initial opacity everywhere)
  }

  // Apply the retinal FOV mask
  applyRetinalMaskToPixels(overlayData, result.mask);

  // Verify: Every pixel where mask is 0 MUST have Alpha = 0 (zero opacity!)
  let nonZeroOutsideCount = 0;
  let nonZeroInsideCount = 0;

  for (let i = 0; i < width * height; i++) {
    const alpha = overlayData[i * 4 + 3];
    if (result.mask[i] === 0) {
      if (alpha !== 0) nonZeroOutsideCount++;
    } else {
      if (alpha > 0) nonZeroInsideCount++;
    }
  }

  assert(nonZeroOutsideCount === 0, `Found ${nonZeroOutsideCount} pixels outside retina with alpha > 0! Must be 0.`);
  assert(nonZeroInsideCount > 0, `Found 0 pixels inside retina with alpha > 0! Must preserve inside pixels.`);

  // Check specific corner coordinates
  const topLeftAlpha = overlayData[(0 * width + 0) * 4 + 3];
  const topRightAlpha = overlayData[(0 * width + 99) * 4 + 3];
  const bottomLeftAlpha = overlayData[(99 * width + 0) * 4 + 3];
  const bottomRightAlpha = overlayData[(99 * width + 99) * 4 + 3];

  assert(topLeftAlpha === 0, 'Top-left corner overlay alpha must be 0');
  assert(topRightAlpha === 0, 'Top-right corner overlay alpha must be 0');
  assert(bottomLeftAlpha === 0, 'Bottom-left corner overlay alpha must be 0');
  assert(bottomRightAlpha === 0, 'Bottom-right corner overlay alpha must be 0');

  console.log('[PASS]: Guaranteed zero overlay opacity (alpha = 0) for all pixels outside retinal mask and corners.');
}

// ---------------------------------------------------------------------------
// TEST 3: Coordinate Validation Within Retinal Mask
// ---------------------------------------------------------------------------
function testCoordinateValidation() {
  const { result } = testRetinalFovMaskCreation();

  // (50%, 50%) is the center of the retina -> Must be inside
  assert(isCoordinateInsideRetina(50, 50, result) === true, 'Center (50%, 50%) must be inside retina');

  // (5%, 5%) is top-left corner -> Must be outside
  assert(isCoordinateInsideRetina(5, 5, result) === false, 'Corner (5%, 5%) must be outside retina');

  // (95%, 95%) is bottom-right corner -> Must be outside
  assert(isCoordinateInsideRetina(95, 95, result) === false, 'Corner (95%, 95%) must be outside retina');

  console.log('[PASS]: Coordinates correctly validated against retinal mask.');
}

// ---------------------------------------------------------------------------
// TEST 4: Elimination of Hardcoded/Synthetic Attention Spots
// ---------------------------------------------------------------------------
function testNoSyntheticSpots() {
  // Case A: rawBackendData is empty / no lesions detected
  const emptyExplainData = ScreeningService.getExplainabilityData('left', {
    left: { attention_regions: [] },
    right: { attention_regions: [] },
  });

  assert(emptyExplainData.attentionRegions.length === 0, 'When attention_regions is empty, must return 0 regions');

  // Case B: rawBackendData is undefined
  const undefinedExplainData = ScreeningService.getExplainabilityData('left', undefined);
  assert(undefinedExplainData.attentionRegions.length === 0, 'When rawBackendData is undefined, must return 0 regions (no synthetic spots!)');

  // Check that old hardcoded coordinates (x=56, y=42, x=64, y=49, x=68, y=44) are NOT present
  const hardcodedCheck = (regions: any[]) => {
    return regions.some((r) => (r.x === 56 && r.y === 42) || (r.x === 64 && r.y === 49) || (r.x === 68 && r.y === 44));
  };
  assert(!hardcodedCheck(emptyExplainData.attentionRegions), 'Hardcoded coordinates found in empty response!');
  assert(!hardcodedCheck(undefinedExplainData.attentionRegions), 'Hardcoded coordinates found in undefined response!');

  // Case C: Real genuine detection outputs are preserved accurately
  const mockGenuineRegions = [
    { x: 48.2, y: 52.1, radius: 24, intensity: 0.95, label: 'Microaneurysms Focus', findingType: 'microaneurysms' },
    { x: 55.4, y: 44.8, radius: 24, intensity: 0.88, label: 'Hemorrhages Focus', findingType: 'hemorrhages' },
  ];

  const genuineExplainData = ScreeningService.getExplainabilityData('left', {
    left: { attention_regions: mockGenuineRegions },
    right: { attention_regions: [] },
  });

  assert(genuineExplainData.attentionRegions.length === 2, 'Must preserve exact genuine detection regions count');
  assert(genuineExplainData.attentionRegions[0].x === 48.2, 'Must preserve exact x coordinate');
  assert(genuineExplainData.attentionRegions[0].findingType === 'microaneurysms', 'Must preserve exact findingType');
  assert(genuineExplainData.attentionRegions[1].findingType === 'hemorrhages', 'Must preserve exact findingType');

  console.log('[PASS]: No synthetic or hardcoded spots rendered. Genuine detection outputs preserved with exact coordinates and types.');
}

// Run all tests
testRetinalFovMaskCreation();
testZeroOpacityOutsideMask();
testCoordinateValidation();
testNoSyntheticSpots();

console.log('================================================================');
console.log('ALL EXPLAINABLE AI REGRESSION TESTS PASSED CLEANLY!');
console.log('================================================================');
