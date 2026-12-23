import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  Eye,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Sliders,
  ShieldAlert,
  ArrowRight,
  Check,
  X,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';
import { useScreening } from '../../context/ScreeningContext';
import { ScreeningService } from '../../services/screeningService';
import {
  computeRetinalFovMask,
  applyRetinalMaskToPixels,
  RetinalFovMaskResult,
} from '../../utils/retinalMask';

export const ExplainableAIPage: React.FC = () => {
  const {
    leftEyeImage,
    rightEyeImage,
    detectionResult,
    activeExplainEye,
    setActiveExplainEye,
    rawBackendData,
    setStep,
  } = useScreening();

  const [showHeatmap, setShowHeatmap] = useState(true);
  const [heatmapOpacity, setHeatmapOpacity] = useState(0.7);
  const [zoomLevel, setZoomLevel] = useState(1.0);
  const [activeFindingFilter, setActiveFindingFilter] = useState<
    'all' | 'microaneurysms' | 'hemorrhages' | 'exudates'
  >('all');
  const [isExplained, setIsExplained] = useState(true);

  const imageRef = useRef<HTMLImageElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const [maskResult, setMaskResult] = useState<RetinalFovMaskResult | null>(null);

  const currentEyeImage = activeExplainEye === 'left' ? leftEyeImage : rightEyeImage;
  const currentEyeDetections = activeExplainEye === 'left' ? detectionResult.left : detectionResult.right;

  // Retrieve genuine detected attention regions from DR Detection output (no synthetic/fake regions)
  const explainData = ScreeningService.getExplainabilityData(activeExplainEye, rawBackendData || undefined);

  // Set of findings that were actually detected in Step 3
  const detectedFindingIds = new Set(
    currentEyeDetections?.findings.filter((f) => f.detected).map((f) => f.id) || []
  );

  // Filter regions based on active filter AND ensure they match actual detected lesions
  const filteredRegions = explainData.attentionRegions.filter((reg) => {
    // If a specific filter is selected, match that finding type
    if (activeFindingFilter !== 'all') {
      if (reg.findingType !== activeFindingFilter) return false;
    }
    // Also verify finding was marked detected in the DR Detection step
    if (reg.findingType === 'exudates') {
      return (
        detectedFindingIds.has('exudates') ||
        detectedFindingIds.has('hard_exudates') ||
        detectedFindingIds.has('soft_exudates')
      );
    }
    return detectedFindingIds.has(reg.findingType);
  });

  const handleZoomIn = () => setZoomLevel((prev) => Math.min(prev + 0.25, 2.5));
  const handleZoomOut = () => setZoomLevel((prev) => Math.max(prev - 0.25, 0.75));
  const handleResetZoom = () => setZoomLevel(1.0);

  // Process uploaded retinal image to generate the Retinal Field-of-View (FOV) mask
  const handleImageLoaded = () => {
    const img = imageRef.current;
    if (!img) return;

    const width = img.naturalWidth || img.clientWidth || 512;
    const height = img.naturalHeight || img.clientHeight || 512;

    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const offCtx = offscreen.getContext('2d');
    if (!offCtx) return;

    try {
      offCtx.drawImage(img, 0, 0, width, height);
      const imgData = offCtx.getImageData(0, 0, width, height);
      const computedMask = computeRetinalFovMask(imgData.data, width, height);
      setMaskResult(computedMask);
    } catch (e) {
      console.warn('Canvas mask fallback (CORS or canvas error):', e);
      const computedMask = computeRetinalFovMask(
        new Uint8ClampedArray(width * height * 4).fill(255),
        width,
        height
      );
      setMaskResult(computedMask);
    }
  };

  // Re-compute mask whenever the active eye image changes
  useEffect(() => {
    setMaskResult(null);
    if (imageRef.current && imageRef.current.complete) {
      handleImageLoaded();
    }
  }, [currentEyeImage, activeExplainEye]);

  // Render Heatmap and Apply Retinal FOV Mask
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    if (!canvas || !maskResult) return;

    const { width, height, mask } = maskResult;
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, width, height);

    // If heatmap toggle is off, or refresh is paused, or no detected regions exist: canvas stays transparent
    if (!showHeatmap || !isExplained || filteredRegions.length === 0) {
      return;
    }

    // 1. Draw genuine localized attention spots
    for (const reg of filteredRegions) {
      const px = (reg.x / 100) * width;
      const py = (reg.y / 100) * height;
      const baseRadius = (reg.radius / 100) * Math.min(width, height);
      const r = Math.max(16, baseRadius * 0.9);

      // Radial color glow
      const grad = ctx.createRadialGradient(px, py, 0, px, py, r * 1.5);
      if (reg.findingType === 'exudates') {
        grad.addColorStop(0, 'rgba(245, 158, 11, 0.92)');
        grad.addColorStop(0.4, 'rgba(217, 119, 6, 0.7)');
        grad.addColorStop(0.7, 'rgba(234, 179, 8, 0.35)');
        grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      } else {
        grad.addColorStop(0, 'rgba(220, 38, 38, 0.92)');
        grad.addColorStop(0.4, 'rgba(234, 88, 12, 0.7)');
        grad.addColorStop(0.7, 'rgba(234, 179, 8, 0.35)');
        grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, r * 1.5, 0, Math.PI * 2);
      ctx.fill();

      // Dashed target boundary marker
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.lineWidth = Math.max(1.5, Math.round(width / 320));
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(px, py, r * 0.75, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. MANDATORY REQUIREMENT 3 & 4:
    // Apply Retinal FOV Mask to the final heatmap after all resizing and coordinate transformations,
    // immediately before rendering the overlay.
    // Guarantees zero heatmap opacity outside the retinal mask, including corners and black background!
    const overlayImgData = ctx.getImageData(0, 0, width, height);
    applyRetinalMaskToPixels(overlayImgData.data, mask);
    ctx.putImageData(overlayImgData, 0, 0);
  }, [maskResult, filteredRegions, showHeatmap, isExplained]);

  return (
    <div id="explainable-ai-page" className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 text-xs font-semibold mb-2 border border-red-200">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Step 5 of Screening Pipeline</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Explainable AI – Visual Evidence
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Explore localized lesion evidence from Model 2 segmentation. Heatmap overlays strictly constrained to the anatomical retinal field.
          </p>
        </div>

        {/* Eye Switcher */}
        <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-xl self-start sm:self-auto border border-slate-200">
          <button
            id="btn-switch-left-eye"
            type="button"
            onClick={() => setActiveExplainEye('left')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeExplainEye === 'left'
                ? 'bg-red-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Left Eye (OS)
          </button>
          <button
            id="btn-switch-right-eye"
            type="button"
            onClick={() => setActiveExplainEye('right')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeExplainEye === 'right'
                ? 'bg-red-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Right Eye (OD)
          </button>
        </div>
      </div>

      {/* Safety & Demonstration Disclaimer */}
      <div className="p-3.5 rounded-xl bg-red-50/70 border border-red-200 text-red-900 text-xs flex items-center gap-2.5">
        <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
        <p className="leading-snug">
          <span className="font-bold">Clinical Explainability Disclaimer:</span> AI attention regions reflect localized lesion activations from Model 2 UNet segmentation. They support clinical screening triage and require ophthalmologist review.
        </p>
      </div>

      {/* Main Interactive Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Visual Heatmap Canvas (Left/Center col-span-7) */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-red-600" />
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                {activeExplainEye === 'left' ? 'Left Eye (OS)' : 'Right Eye (OD)'} Retinal Attention Map
              </h3>
            </div>

            {/* Toggle Heatmap Switch */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-600">Overlay Heatmap</span>
              <button
                id="toggle-heatmap-visibility"
                type="button"
                onClick={() => setShowHeatmap(!showHeatmap)}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                  showHeatmap ? 'bg-red-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                    showHeatmap ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Interactive Viewer Canvas */}
          <div className="relative rounded-2xl overflow-hidden bg-slate-950 min-h-[420px] aspect-square w-full flex items-center justify-center border border-slate-200 shadow-inner">
            {currentEyeImage ? (
              <div
                className="relative max-w-full max-h-full flex items-center justify-center transition-transform duration-200 ease-out"
                style={{ transform: `scale(${zoomLevel})` }}
              >
                {/* Image and Canvas aligned container with exact coordinate match */}
                <div className="relative inline-block overflow-hidden rounded-xl shadow-lg">
                  {/* Base Retinal Fundus */}
                  <img
                    ref={imageRef}
                    src={currentEyeImage}
                    alt="Fundus Retinal Scan"
                    crossOrigin="anonymous"
                    onLoad={handleImageLoaded}
                    className="max-h-[500px] w-auto max-w-full object-contain block pointer-events-none select-none"
                  />

                  {/* Masked Heatmap Canvas Layer (Strict zero opacity outside retina) */}
                  <canvas
                    ref={overlayCanvasRef}
                    className="absolute inset-0 w-full h-full pointer-events-none transition-opacity duration-200"
                    style={{ opacity: heatmapOpacity }}
                  />

                  {/* Empty state message when no regions detected or matching filter */}
                  {(!filteredRegions || filteredRegions.length === 0) && isExplained && (
                    <div className="absolute inset-x-3 bottom-3 bg-slate-900/85 backdrop-blur-md px-3 py-2 rounded-xl border border-white/10 text-center text-xs text-slate-200 pointer-events-none">
                      <span className="font-semibold text-amber-300">No localized detection evidence available</span>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        {activeFindingFilter === 'all'
                          ? 'No pathological lesion foci detected in this retinal field.'
                          : `No pathological ${activeFindingFilter} detected in this retinal field.`}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-slate-400 text-xs">No Retinal Image Available</div>
            )}

            {/* In-Canvas Floating Overlay Badge */}
            <div className="absolute top-3 left-3 bg-black/70 backdrop-blur-md px-2.5 py-1 rounded-lg text-[10px] text-white font-mono border border-white/10 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <span>Model 2 Saliency • Zoom: {(zoomLevel * 100).toFixed(0)}%</span>
            </div>

            {/* In-Canvas Mask Active Badge */}
            <div className="absolute top-3 right-3 bg-black/70 backdrop-blur-md px-2.5 py-1 rounded-lg text-[10px] text-emerald-300 font-mono border border-emerald-500/20 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-emerald-400" />
              <span>FOV Mask: Active</span>
            </div>
          </div>

          {/* Interactive Controls Bar: Opacity + Zoom */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 items-center">
            {/* Opacity Slider */}
            <div className="space-y-1">
              <div className="flex justify-between items-center text-[11px] font-semibold text-slate-700">
                <span className="flex items-center gap-1.5">
                  <Sliders className="w-3 h-3 text-red-600" />
                  Heatmap Opacity
                </span>
                <span className="font-mono text-red-700 font-bold">
                  {Math.round(heatmapOpacity * 100)}%
                </span>
              </div>
              <input
                id="slider-heatmap-opacity"
                type="range"
                min="0.1"
                max="1"
                step="0.05"
                value={heatmapOpacity}
                onChange={(e) => setHeatmapOpacity(parseFloat(e.target.value))}
                disabled={!showHeatmap}
                className="w-full accent-red-600 cursor-pointer"
              />
            </div>

            {/* Zoom Controls */}
            <div className="flex items-center justify-between sm:justify-end gap-2">
              <span className="text-[11px] font-semibold text-slate-600 sm:hidden">
                Zoom Canvas:
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  id="btn-zoom-in"
                  type="button"
                  onClick={handleZoomIn}
                  className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                  title="Zoom In"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  id="btn-zoom-out"
                  type="button"
                  onClick={handleZoomOut}
                  className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <button
                  id="btn-reset-zoom"
                  type="button"
                  onClick={handleResetZoom}
                  className="px-2 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  title="Reset Zoom"
                >
                  <RotateCcw className="w-3 h-3 text-slate-500" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          </div>

          {/* Finding Filter Buttons */}
          <div className="space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Filter Visual Evidence by Finding:
            </span>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'all', label: 'All Lesions' },
                  { id: 'microaneurysms', label: 'Microaneurysms' },
                  { id: 'hemorrhages', label: 'Hemorrhages' },
                  { id: 'exudates', label: 'Exudates' },
                ] as const
              ).map((btn) => {
                const isActive = activeFindingFilter === btn.id;
                return (
                  <button
                    key={btn.id}
                    id={`btn-filter-${btn.id}`}
                    type="button"
                    onClick={() => setActiveFindingFilter(btn.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-red-600 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {btn.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Side: Visual Evidence Details Cards (col-span-5) */}
        <div className="lg:col-span-5 space-y-4">
          {/* Card 1: DETECTED FINDINGS */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                1. DR Detection Output
              </span>
              <span className="text-[10px] font-semibold text-red-700 bg-red-50 px-2 py-0.5 rounded border border-red-100">
                Eye: {activeExplainEye === 'left' ? 'Left (OS)' : 'Right (OD)'}
              </span>
            </div>

            <div className="space-y-2">
              {currentEyeDetections?.findings && currentEyeDetections.findings.length > 0 ? (
                currentEyeDetections.findings.map((f) => (
                  <div
                    key={f.id}
                    className={`p-2.5 rounded-xl border flex items-center justify-between text-xs ${
                      f.detected
                        ? 'bg-red-50/50 border-red-200 text-red-950 font-semibold'
                        : 'bg-slate-50 border-slate-200 text-slate-500'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {f.detected ? (
                        <span className="w-5 h-5 rounded-full bg-red-100 text-red-700 flex items-center justify-center">
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      ) : (
                        <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-400 flex items-center justify-center">
                          <X className="w-3.5 h-3.5" />
                        </span>
                      )}
                      <span>
                        {f.name} {f.detected ? 'detected' : 'not detected'}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono opacity-80">
                      {f.confidence.toFixed(0)}%
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-400 italic">No detection output available yet</p>
              )}
            </div>
          </div>

          {/* Card 2: HEATMAP EVIDENCE */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block pb-2 border-b border-slate-100">
              2. Heatmap Evidence & Masking
            </span>
            <p className="text-xs text-slate-600 leading-relaxed">
              {filteredRegions.length > 0
                ? `Model 2 segmentation localized ${filteredRegions.length} pathological focus region(s) in this retinal field. All activations are strictly bounded to the anatomical retinal mask.`
                : 'No pathological lesion foci localized for this selection. The segmentation network detected no significant activations above threshold.'}
            </p>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <span className="w-3 h-3 rounded-full bg-red-600 shrink-0" />
              <span>Microaneurysm & Blot Hemorrhage Focus</span>
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <span className="w-3 h-3 rounded-full bg-amber-500 shrink-0" />
              <span>Hard & Soft Exudate Deposition Focus</span>
            </div>
          </div>

          {/* Card 3: CONFIDENCE */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block pb-2 border-b border-slate-100">
              3. Screening Confidence
            </span>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  Reliable Mask Alignment
                </span>
              </div>
              <span className="text-[11px] text-slate-500 font-medium">
                Retinal FOV Enforced
              </span>
            </div>
          </div>

          {/* Card 4: VISUAL EXPLANATION LABELS */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block pb-2 border-b border-slate-100">
              4. Visual Explanation Legend
            </span>
            <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
              <div className="p-2 rounded-lg bg-red-50 border border-red-200 text-red-900 text-center">
                MA / HE Cluster
              </div>
              <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-center">
                Exudates Focus
              </div>
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-slate-800 text-center">
                Dashed: Peak Focus
              </div>
              <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-center">
                FOV Mask: Zero Edge Bleed
              </div>
            </div>
          </div>

          {/* Trigger EXPLAIN AI button */}
          <button
            id="btn-explain-ai-refresh"
            type="button"
            onClick={() => setIsExplained(true)}
            className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-red-400" />
            <span>EXPLAIN AI (Re-render Attention Map)</span>
          </button>
        </div>
      </div>

      {/* Navigation Footer */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="text-xs text-slate-500">
          Step 5 complete • Ready to view consolidated screening summary and generate clinical report.
        </div>

        <button
          id="btn-proceed-to-summary"
          type="button"
          onClick={() => setStep('summary')}
          className="w-full sm:w-auto px-7 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md shadow-red-600/20 transition-all cursor-pointer"
        >
          <span>VIEW SCREENING SUMMARY</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
