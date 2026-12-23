import React, { useRef, useState, useEffect } from 'react';
import {
  ScanEye,
  Upload,
  RefreshCw,
  Trash2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  Eye,
  Sparkles,
  Loader2,
  Camera,
  X,
} from 'lucide-react';
import { useScreening } from '../../context/ScreeningContext';
import { EyeSide, EyeImageQuality } from '../../types';
import {
  SAMPLE_NORMAL_FUNDUS,
  SAMPLE_DR_MODERATE,
  SAMPLE_BAD_QUALITY,
} from '../../utils/sampleImages';

export const ImageQualityPage: React.FC = () => {
  const {
    leftEyeImage,
    rightEyeImage,
    setEyeImage,
    removeEyeImage,
    qualityResult,
    isCheckingQuality,
    qualityErrorMsg,
    runQualityCheck,
    setStep,
  } = useScreening();

  const leftFileInputRef = useRef<HTMLInputElement>(null);
  const rightFileInputRef = useRef<HTMLInputElement>(null);

  // Camera state and refs
  const [activeCameraEye, setActiveCameraEye] = useState<EyeSide | null>(null);
  const [cameraError, setCameraError] = useState<{ eye: EyeSide; message: string } | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setActiveCameraEye(null);
  };

  const startCamera = async (eye: EyeSide) => {
    stopCamera();
    setCameraError(null);

    if (!navigator?.mediaDevices?.getUserMedia) {
      setCameraError({
        eye,
        message: 'Camera API is not supported in this browser environment.',
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setActiveCameraEye(eye);
    } catch (err: any) {
      console.error('Camera access error:', err);
      let message = 'Unable to access camera. Please allow camera permissions.';
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        message = 'Camera permission was denied. Please allow camera access in browser settings.';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        message = 'No camera device found on this system.';
      } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        message = 'Camera is already in use by another application.';
      }
      setCameraError({ eye, message });
      stopCamera();
    }
  };

  const capturePhoto = (eye: EyeSide) => {
    const video = videoRef.current;
    if (!video) return;

    try {
      const canvas = document.createElement('canvas');
      const width = video.videoWidth || 640;
      const height = video.videoHeight || 480;
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
        setEyeImage(eye, dataUrl);
      }
    } catch (err) {
      console.error('Failed to capture photo:', err);
    } finally {
      stopCamera();
    }
  };

  // Ensure camera streams are stopped when component unmounts
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  // Ensure video element receives stream whenever activeCameraEye changes
  useEffect(() => {
    if (activeCameraEye && videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
        videoRef.current.play().catch(() => {});
      }
    }
  }, [activeCameraEye]);

  const handleFileUpload = (eye: EyeSide, file: File) => {
    if (!file) return;
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png'];
    if (!validTypes.includes(file.type)) {
      alert('Only JPG, JPEG, and PNG formats are supported.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      if (typeof e.target?.result === 'string') {
        setEyeImage(eye, e.target.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const bothImagesUploaded = Boolean(leftEyeImage && rightEyeImage);
  const bothPassed = Boolean(
    qualityResult.passed &&
    qualityResult.left?.status === 'GOOD' &&
    qualityResult.right?.status === 'GOOD'
  );
  const hasFailedImage = Boolean(
    (qualityResult.left && qualityResult.left.status === 'BAD') ||
    (qualityResult.right && qualityResult.right.status === 'BAD')
  );

  const renderQualityBadge = (quality: EyeImageQuality | null) => {
    if (!quality) {
      return (
        <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-500 text-xs font-semibold">
          <span>Pending Quality Check</span>
        </div>
      );
    }

    if (quality.status === 'GOOD') {
      return (
        <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          <span>GOOD QUALITY</span>
        </div>
      );
    }

    return (
      <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-100 text-red-800 border border-red-300 text-xs font-bold">
        <XCircle className="w-3.5 h-3.5 text-red-600" />
        <span>BAD QUALITY</span>
      </div>
    );
  };

  const renderEyeCard = (eye: EyeSide, title: string, imageSrc: string | null, quality: EyeImageQuality | null) => {
    const fileRef = eye === 'left' ? leftFileInputRef : rightFileInputRef;

    return (
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between space-y-4">
        <div>
            {/* Card Header */}
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-red-50 text-red-700 flex items-center justify-center font-bold text-xs border border-red-100">
                {eye === 'left' ? 'OS' : 'OD'}
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">{title}</h3>
                <p className="text-[11px] text-slate-400">
                  {eye === 'left' ? 'Oculus Sinister (Left)' : 'Oculus Dexter (Right)'}
                </p>
              </div>
            </div>

            {renderQualityBadge(quality)}
          </div>

          {/* Hidden File Input */}
          <input
            ref={fileRef}
            type="file"
            accept=".jpg,.jpeg,.png"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFileUpload(eye, file);
              e.target.value = '';
            }}
          />

          {/* Camera Error Message */}
          {cameraError && cameraError.eye === eye && (
            <div className="mt-3 p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                <span>{cameraError.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setCameraError(null)}
                className="text-red-600 hover:text-red-800 text-xs p-1 cursor-pointer"
                title="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Image Preview / Camera / Upload Area */}
          <div className="mt-4">
            {activeCameraEye === eye ? (
              <div className="space-y-3">
                <div className="relative rounded-xl overflow-hidden bg-slate-950 aspect-square max-h-72 w-full flex items-center justify-center border border-slate-200 shadow-inner">
                  <video
                    ref={(el) => {
                      videoRef.current = el;
                      if (el && streamRef.current && el.srcObject !== streamRef.current) {
                        el.srcObject = streamRef.current;
                        el.play().catch(() => {});
                      }
                    }}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-3 left-3 bg-red-600/90 text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                    <span>Live Camera</span>
                  </div>
                </div>

                {/* Camera Actions */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => capturePhoto(eye)}
                    className="flex-1 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Capture Photo</span>
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5 text-slate-500" />
                    <span>Cancel</span>
                  </button>
                </div>
              </div>
            ) : imageSrc ? (
              <div className="space-y-3">
                <div className="relative rounded-xl overflow-hidden bg-slate-950 aspect-square max-h-72 w-full flex items-center justify-center border border-slate-200 shadow-inner group">
                  <img
                    src={imageSrc}
                    alt={`${title} Preview`}
                    className="w-full h-full object-contain"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="px-3 py-1.5 rounded-lg bg-white/90 hover:bg-white text-slate-900 text-xs font-semibold flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Replace</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => startCamera(eye)}
                      className="px-3 py-1.5 rounded-lg bg-white/90 hover:bg-white text-slate-900 text-xs font-semibold flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Camera</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeEyeImage(eye)}
                      className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                      <span>Replace Image</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => startCamera(eye)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5 text-slate-500" />
                      <span>Take Photo</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeEyeImage(eye)}
                    className="px-2.5 py-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-600 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-red-500" />
                    <span>Remove Image</span>
                  </button>
                </div>
              </div>
            ) : (
              <div
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleFileUpload(eye, file);
                }}
                className="rounded-xl border-2 border-dashed border-slate-300 hover:border-red-500 bg-slate-50/70 hover:bg-red-50/20 aspect-square max-h-72 w-full flex flex-col items-center justify-center p-6 text-center transition-all cursor-pointer group"
              >
                <div className="w-12 h-12 rounded-full bg-red-100/70 text-red-700 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                  <Upload className="w-6 h-6" />
                </div>
                <p className="text-xs font-bold text-slate-800">
                  Upload {title}
                </p>
                <p className="text-[11px] text-slate-500 mt-1 max-w-[200px]">
                  Drag and drop retinal fundus file or click to browse
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-600 text-[10px] font-semibold">
                    JPG, JPEG, PNG
                  </span>
                  <span className="text-[11px] text-slate-400">or</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      startCamera(eye);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5 text-slate-600" />
                    <span>Take Photo</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Quality Assessment Breakdown UI */}
          {quality && (
            <div className="mt-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                <span>Quality Inspection Metrics</span>
                <span className={quality.status === 'GOOD' ? 'text-emerald-700' : 'text-red-700'}>
                  {quality.status === 'GOOD' ? 'Passed Quality Check' : 'Failed Quality Criteria'}
                </span>
              </div>

              {/* AI Model Tag */}
              {quality.classification && (
                <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px]">
                  <span className="font-semibold text-slate-600 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-red-600" />
                    AI Validation:
                  </span>
                  <span className={`font-bold px-2 py-0.5 rounded text-[10px] ${
                    quality.classification === 'FUNDUS'
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : 'bg-red-100 text-red-800 border border-red-300'
                  }`}>
                    {quality.classification} {quality.confidence ? `(${quality.confidence}%)` : ''}
                  </span>
                </div>
              )}

              {/* Progress bars */}
              <div className="space-y-1.5 text-[11px]">
                <div className="flex justify-between text-slate-600 font-medium">
                  <span>Focus / Sharpness</span>
                  <span className="font-bold text-slate-800">{quality.focusScore}%</span>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-1.5">
                  <div
                    className={`h-1.5 rounded-full ${quality.focusScore > 70 ? 'bg-emerald-500' : 'bg-red-500'}`}
                    style={{ width: `${quality.focusScore}%` }}
                  />
                </div>

                <div className="flex justify-between text-slate-600 font-medium pt-1">
                  <span>Illumination & Exposure</span>
                  <span className="font-bold text-slate-800">{quality.illuminationScore}%</span>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-1.5">
                  <div
                    className={`h-1.5 rounded-full ${quality.illuminationScore > 70 ? 'bg-emerald-500' : 'bg-red-500'}`}
                    style={{ width: `${quality.illuminationScore}%` }}
                  />
                </div>

                <div className="flex justify-between text-slate-600 font-medium pt-1">
                  <span>Retinal Field Visibility</span>
                  <span className="font-bold text-slate-800">{quality.fieldVisibilityScore}%</span>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-1.5">
                  <div
                    className={`h-1.5 rounded-full ${quality.fieldVisibilityScore > 70 ? 'bg-emerald-500' : 'bg-red-500'}`}
                    style={{ width: `${quality.fieldVisibilityScore}%` }}
                  />
                </div>
              </div>

              {/* Status Message */}
              <p
                className={`text-[11px] leading-tight font-medium p-2 rounded-lg ${
                  quality.status === 'GOOD'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-red-50 text-red-800 border border-red-200'
                }`}
              >
                {quality.message}
              </p>
            </div>
          )}
        </div>

        {/* Quick Sample Selector for this Eye */}
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
          <span className="font-medium">Quick Preset:</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setEyeImage(eye, SAMPLE_DR_MODERATE)}
              className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-semibold cursor-pointer"
            >
              Clear Scan
            </button>
            <button
              type="button"
              onClick={() => setEyeImage(eye, SAMPLE_BAD_QUALITY)}
              className="px-2 py-0.5 rounded bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-[10px] font-semibold cursor-pointer"
            >
              Blurry/Bad Scan
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div id="image-quality-page" className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 text-xs font-semibold mb-2 border border-red-200">
            <ScanEye className="w-3.5 h-3.5" />
            <span>Step 2 of Screening Pipeline</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Retinal Image Quality Assessment
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Upload clear retinal images of both eyes. Both eyes must pass sharpness and illumination checks.
          </p>
        </div>

        {/* Demo Fast Fill */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setEyeImage('left', SAMPLE_DR_MODERATE);
              setEyeImage('right', SAMPLE_NORMAL_FUNDUS);
            }}
            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-red-50 hover:text-red-700 text-slate-700 text-xs font-semibold border border-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-red-600" />
            <span>Load Both Clear Images</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEyeImage('left', SAMPLE_BAD_QUALITY);
              setEyeImage('right', SAMPLE_NORMAL_FUNDUS);
            }}
            className="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-800 text-xs font-semibold border border-red-200 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
            <span>Test Bad Image Rejection</span>
          </button>
        </div>
      </div>

      {/* Rejection / Validation Warning Banner */}
      {qualityErrorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-3">
          <XCircle className="w-5 h-5 text-red-600 shrink-0" />
          <div>
            <p className="font-bold text-red-900">Image Quality Rejection</p>
            <p className="mt-0.5">{qualityErrorMsg}</p>
          </div>
        </div>
      )}

      {/* Two Eye Upload Columns */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {renderEyeCard('left', 'Left Eye Retinal Image', leftEyeImage, qualityResult.left)}
        {renderEyeCard('right', 'Right Eye Retinal Image', rightEyeImage, qualityResult.right)}
      </div>

      {/* Bottom Action Card */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-50 text-red-700 flex items-center justify-center shrink-0 border border-red-100">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-slate-800">
              Quality Gatekeeping Rule
            </h4>
            <p className="text-[11px] text-slate-500">
              Screening requires both eye images to pass focus &gt;75%, illumination &gt;75%, and visible macular fields.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
          {/* CHECK IMAGE QUALITY Button */}
          <button
            id="btn-check-image-quality"
            type="button"
            onClick={runQualityCheck}
            disabled={!bothImagesUploaded || isCheckingQuality}
            className={`w-full sm:w-auto px-6 py-3 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
              bothImagesUploaded && !isCheckingQuality
                ? 'bg-slate-900 hover:bg-slate-800 text-white shadow-md'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            {isCheckingQuality ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Checking Image Quality...</span>
              </>
            ) : (
              <>
                <ScanEye className="w-4 h-4 text-red-400" />
                <span>CHECK IMAGE QUALITY</span>
              </>
            )}
          </button>

          {/* DR DETECTION Button (Only enabled when BOTH are GOOD) */}
          <button
            id="btn-continue-to-detection"
            type="button"
            onClick={() => setStep('detection')}
            disabled={!bothPassed}
            className={`w-full sm:w-auto px-7 py-3 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
              bothPassed
                ? 'bg-red-600 hover:bg-red-700 text-white shadow-md shadow-red-600/20'
                : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
            }`}
          >
            <span>DR DETECTION</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
