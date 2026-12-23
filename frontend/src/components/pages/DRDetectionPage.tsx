import React, { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Loader2,
  Sparkles,
  AlertCircle,
  RefreshCw,
  Check,
  X,
  ShieldAlert,
} from 'lucide-react';
import { useScreening } from '../../context/ScreeningContext';
import { RetinalFinding, EyeSide } from '../../types';

export const DRDetectionPage: React.FC = () => {
  const {
    leftEyeImage,
    rightEyeImage,
    detectionResult,
    isDetecting,
    runDRDetection,
    setStep,
  } = useScreening();

  const isDetectionCompleted = Boolean(detectionResult.left && detectionResult.right);
  const [detectionProgress, setDetectionProgress] = useState(0);

  // Automatically run detection on page mount if not yet analyzed
  useEffect(() => {
    if (!isDetectionCompleted && !isDetecting && leftEyeImage && rightEyeImage) {
      runDRDetection();
    }
  }, []);

  // Animate progress when isDetecting is true
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isDetecting) {
      setDetectionProgress(15);
      interval = setInterval(() => {
        setDetectionProgress((prev) => {
          if (prev >= 92) return prev;
          return prev + 15;
        });
      }, 200);
    } else if (isDetectionCompleted) {
      setDetectionProgress(100);
    }
    return () => clearInterval(interval);
  }, [isDetecting, isDetectionCompleted]);

  const renderFindingRow = (finding: RetinalFinding) => {
    return (
      <div
        key={finding.id}
        id={`finding-row-${finding.id}`}
        className={`p-3.5 rounded-xl border transition-all ${
          finding.detected
            ? 'bg-red-50/50 border-red-200'
            : 'bg-emerald-50/40 border-emerald-200/70'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-bold ${
                finding.detected
                  ? 'bg-red-100 text-red-700'
                  : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {finding.detected ? <AlertCircle className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
            </div>
            <div>
              <span className="text-xs font-bold text-slate-800 tracking-wide uppercase">
                {finding.name}
              </span>
              <p className="text-[11px] text-slate-500 line-clamp-1">{finding.description}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Finding status pill */}
            <div
              className={`px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5 shadow-xs ${
                finding.detected
                  ? 'bg-red-600 text-white'
                  : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
              }`}
            >
              {finding.detected ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>DETECTED ✓</span>
                </>
              ) : (
                <>
                  <X className="w-3.5 h-3.5 text-emerald-600" />
                  <span>NOT DETECTED ✕</span>
                </>
              )}
            </div>

            {/* Confidence Percentage */}
            <div className="text-right min-w-[50px]">
              <span className="text-xs font-bold text-slate-800">
                {finding.confidence.toFixed(1)}%
              </span>
              <p className="text-[9px] text-slate-400 uppercase font-semibold">Confidence</p>
            </div>
          </div>
        </div>

        {/* Small Confidence Bar Indicator */}
        <div className="mt-2.5 w-full bg-slate-200/80 rounded-full h-1.5">
          <div
            className={`h-1.5 rounded-full transition-all duration-500 ${
              finding.detected ? 'bg-red-600' : 'bg-emerald-500'
            }`}
            style={{ width: `${finding.confidence}%` }}
          />
        </div>
      </div>
    );
  };

  const renderEyeDetectionCard = (
    eye: EyeSide,
    title: string,
    imageSrc: string | null,
    findings: RetinalFinding[] | undefined
  ) => {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
        {/* Card Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-red-50 text-red-700 flex items-center justify-center font-bold text-xs border border-red-100">
              {eye === 'left' ? 'OS' : 'OD'}
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">{title}</h3>
              <p className="text-[11px] text-slate-400">
                {eye === 'left' ? 'Oculus Sinister (Left Eye)' : 'Oculus Dexter (Right Eye)'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            <span>Quality Checked</span>
          </div>
        </div>

        {/* Fundus Preview Thumbnail */}
        <div className="relative rounded-xl overflow-hidden bg-slate-950 aspect-4/3 w-full border border-slate-200 shadow-inner flex items-center justify-center">
          {imageSrc ? (
            <img
              src={imageSrc}
              alt={title}
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-slate-500 text-xs">
              No Image Uploaded
            </div>
          )}

          {/* Real-time Scanning overlay during detection */}
          {isDetecting && (
            <div className="absolute inset-0 bg-red-950/30 backdrop-blur-[1px] flex flex-col items-center justify-center text-white">
              <div className="w-12 h-12 rounded-full border-2 border-red-400 border-t-transparent animate-spin mb-2" />
              <span className="text-xs font-bold tracking-wider uppercase text-red-200">
                Scanning Micro-lesions...
              </span>
              <div className="absolute inset-x-0 h-0.5 bg-red-500/80 shadow-[0_0_12px_rgba(239,68,68,0.8)] animate-pulse" />
            </div>
          )}
        </div>

        {/* Lesion Summary Counter */}
        {findings && !isDetecting && (
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs">
            <span className="text-slate-600 font-medium">Pathology Lesion Count</span>
            <span className="font-bold text-red-700 bg-red-50 border border-red-200 px-2.5 py-0.5 rounded-full">
              {findings.filter((f) => f.detected).length} of 3 Detected
            </span>
          </div>
        )}

        {/* Findings List */}
        <div className="space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Retinal Abnormality Screening Results
          </p>

          {!imageSrc ? (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Please return to Step 2 and upload a retinal image.</span>
            </div>
          ) : isDetecting ? (
            <div className="p-6 text-center rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 space-y-3">
              <Loader2 className="w-6 h-6 text-red-600 animate-spin mx-auto" />
              <p className="font-medium">Classifying microaneurysms, hemorrhages, and exudates...</p>
            </div>
          ) : !findings ? (
            <div className="p-6 text-center rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-400 space-y-2">
              <Activity className="w-6 h-6 text-slate-300 mx-auto" />
              <p>Analyzing retinal image findings...</p>
            </div>
          ) : (
            findings.map((f) => renderFindingRow(f))
          )}
        </div>
      </div>
    );
  };

  return (
    <div id="dr-detection-page" className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 text-xs font-semibold mb-2 border border-red-200">
            <Activity className="w-3.5 h-3.5" />
            <span>Step 3 of Screening Pipeline</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Diabetic Retinopathy Detection
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            AI screening for Microaneurysms, Hemorrhages, and Exudates across both eyes.
          </p>
        </div>

        {/* Screening Progress Indicator */}
        <div className="px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-right min-w-[200px]">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Analysis Status
          </span>
          <div className="flex items-center justify-end gap-2 mt-0.5">
            {isDetecting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-red-600" />
                <span className="text-xs font-bold text-red-700">Detecting Pathologies...</span>
              </>
            ) : isDetectionCompleted ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-xs font-bold text-slate-800">Complete (2/2 Eyes)</span>
              </>
            ) : (
              <span className="text-xs font-bold text-slate-500">Initializing...</span>
            )}
          </div>
        </div>
      </div>

      {/* Dual AI Models Connected Pipeline Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-xs shrink-0">
              M1
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-slate-800">Model 1: Fundus Quality</span>
                <span className="text-[10px] px-1.5 py-0.2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded font-medium">Passed</span>
              </div>
              <p className="text-[11px] text-slate-500 font-mono">image processing.pth (MobileNetV3)</p>
            </div>
          </div>
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
        </div>

        <div className="p-3.5 rounded-xl bg-red-50/60 border border-red-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-red-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
              M2
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-slate-900">Model 2: DR Lesion Detector</span>
                <span className="text-[10px] px-1.5 py-0.2 bg-red-100 text-red-800 border border-red-200 rounded font-medium">
                  {isDetecting ? 'Inference...' : (isDetectionCompleted ? 'Analyzed' : 'Ready')}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-mono">detection.pth (UNet 4-Ch: MA, HE, EX, SE)</p>
            </div>
          </div>
          <Sparkles className="w-4 h-4 text-red-600 shrink-0" />
        </div>
      </div>

      {/* Loading Banner with Animated Progress */}
      {isDetecting && (
        <div className="p-4 rounded-xl bg-red-50/80 border border-red-200 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-red-900">
            <div className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 text-red-600 animate-spin" />
              <span>Deep Learning Inference in Progress</span>
            </div>
            <span>{detectionProgress}%</span>
          </div>
          <div className="w-full bg-red-200 rounded-full h-2 overflow-hidden">
            <div
              className="bg-red-600 h-2 rounded-full transition-all duration-300 ease-out"
              style={{ width: `${detectionProgress}%` }}
            />
          </div>
          <p className="text-[11px] text-red-700">
            Segmenting retinal micro-vasculature, identifying focal microaneurysms, intraretinal hemorrhages, and lipid exudates.
          </p>
        </div>
      )}

      {/* Dual Eye Detection Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {renderEyeDetectionCard(
          'left',
          'Left Eye Retinal Findings',
          leftEyeImage,
          detectionResult.left?.findings
        )}
        {renderEyeDetectionCard(
          'right',
          'Right Eye Retinal Findings',
          rightEyeImage,
          detectionResult.right?.findings
        )}
      </div>

      {/* Bottom Action Bar */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-50 text-red-700 flex items-center justify-center shrink-0 border border-red-100">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-slate-800">
              Clinical Verification Notice
            </h4>
            <p className="text-[11px] text-slate-500 max-w-lg">
              Screening prototype. Micro-lesion detections are algorithmic indicators and must be confirmed by an eye-care professional.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          {/* Option to re-run detection */}
          {isDetectionCompleted && (
            <button
              type="button"
              onClick={runDRDetection}
              disabled={isDetecting}
              className="px-4 py-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isDetecting ? 'animate-spin' : ''}`} />
              <span>Re-analyze</span>
            </button>
          )}

          {/* CONTINUE TO SEVERITY ASSESSMENT Button */}
          <button
            id="btn-continue-to-severity"
            type="button"
            onClick={() => setStep('severity')}
            disabled={!isDetectionCompleted || isDetecting}
            className={`w-full sm:w-auto px-7 py-3 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
              isDetectionCompleted && !isDetecting
                ? 'bg-red-600 hover:bg-red-700 text-white shadow-md shadow-red-600/20'
                : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
            }`}
          >
            <span>CONTINUE TO SEVERITY ASSESSMENT</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
