import React from 'react';
import {
  Layers,
  ArrowRight,
  ShieldAlert,
  Sparkles,
  Info,
  Calendar,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { useScreening } from '../../context/ScreeningContext';
import { DR_SEVERITY_LEVELS } from '../../services/screeningService';
import { DRSeverityLevel, EyeSide, EyeSeverityResult } from '../../types';

export const SeverityAssessmentPage: React.FC = () => {
  const {
    severityResult,
    detectionResult,
    setStep,
    leftEyeImage,
    rightEyeImage,
    isAssessingSeverity,
    runSeverityAssessment,
  } = useScreening();

  // Auto-trigger severity assessment if the right eye result is missing but detection is complete
  // This handles the edge case where the user navigates directly to this step.
  React.useEffect(() => {
    const severityMissing = !severityResult.left || !severityResult.right;
    const detectionDone = Boolean(detectionResult.left && detectionResult.right);
    if (severityMissing && detectionDone && !isAssessingSeverity) {
      runSeverityAssessment();
    }
  }, [severityResult.left, severityResult.right, detectionResult.left, detectionResult.right]);

  const allLevels: DRSeverityLevel[] = [0, 1, 2, 3, 4];

  const renderEyeSeverityBlock = (
    eye: EyeSide,
    title: string,
    imageSrc: string | null,
    sev: EyeSeverityResult | null
  ) => {
    const isAvailable = Boolean(sev?.isAvailable && typeof sev?.level === 'number');
    const currentLevel = isAvailable && typeof sev?.level === 'number' ? (sev.level as 0 | 1 | 2 | 3 | 4) : null;
    const currentInfo = currentLevel !== null ? DR_SEVERITY_LEVELS[currentLevel] : null;

    return (
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5">
        {/* Eye Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-red-50 text-red-700 flex items-center justify-center font-bold text-xs border border-red-100">
              {eye === 'left' ? 'OS' : 'OD'}
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">{title}</h3>
              <p className="text-[11px] text-slate-400">
                {eye === 'left' ? 'Left Retinal Evaluation' : 'Right Retinal Evaluation'}
              </p>
            </div>
          </div>

          <div className={`px-3 py-1 rounded-full text-xs font-bold border ${
            isAvailable && currentInfo ? currentInfo.badgeBg : 'bg-amber-50 text-amber-700 border-amber-200'
          }`}>
            <span>
              {isAvailable && currentInfo
                ? `Level ${currentLevel} • ${currentInfo.name}`
                : 'Offline • Severity Classifier'}
            </span>
          </div>
        </div>

        {/* Big Severity Display Badge */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              DR SEVERITY
            </span>
            <div className="text-xl font-black text-slate-900">
              {isAvailable && currentLevel !== null ? `Level ${currentLevel}` : 'Unavailable'}
            </div>
            <p className="text-sm font-bold text-red-700">
              {isAvailable && currentInfo ? currentInfo.name : (sev?.name || 'Severity Classifier Offline')}
            </p>
          </div>

          <div className="text-right">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Model 3 Confidence
            </span>
            <div className="text-sm font-extrabold text-slate-900">
              {isAvailable ? `${(sev?.confidence ?? 0).toFixed(1)}%` : 'Offline'}
            </div>
            <span className={`text-[10px] font-semibold ${isAvailable ? 'text-emerald-600' : 'text-amber-600'}`}>
              {isAvailable ? 'MobileNetV3 (severity.pth)' : 'Pending Model Load'}
            </span>
          </div>
        </div>

        {/* Informational notice when Severity Classifier is not present */}
        {!isAvailable && (
          <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-amber-900">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              <span>Severity Grading Offline</span>
            </div>
            <p className="text-[11px] text-amber-800 leading-relaxed">
              Model 3 (<span className="font-mono text-[10px]">severity.pth</span>) is currently unavailable. Please verify the backend checkpoint is loaded.
            </p>
          </div>
        )}

        {/* Visual Severity Scale 0 to 4 */}
        <div className="space-y-2">
          <div className="flex justify-between items-center text-xs font-bold text-slate-700">
            <span>ICDR Severity Progression</span>
            <span>{isAvailable && currentLevel !== null ? `Level ${currentLevel} of 4` : 'Reference Standard'}</span>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {allLevels.map((lvl) => {
              const info = DR_SEVERITY_LEVELS[lvl];
              const isSelected = isAvailable && lvl === currentLevel;
              return (
                <div
                  key={lvl}
                  className={`p-2 rounded-lg text-center border transition-all ${
                    isSelected
                      ? 'border-red-600 bg-red-600 text-white shadow-xs scale-102 ring-2 ring-red-500/20'
                      : 'border-slate-200 bg-slate-50 text-slate-500 opacity-60'
                  }`}
                >
                  <p className="text-[10px] font-bold uppercase leading-none">
                    L{lvl}
                  </p>
                  <p className="text-[9px] font-semibold truncate mt-1">
                    {info.name.replace(' NPDR', '').replace('No DR', 'None')}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Multi-Class Probability Distribution */}
        {isAvailable && (sev?.probabilities || sev?.levelProbabilities) && (
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
            <div className="flex items-center justify-between font-bold text-slate-800 text-[11px]">
              <span>Model 3 Probability Distribution</span>
              <span className="text-[10px] text-slate-400 font-mono">Softmax 5-Class</span>
            </div>
            <div className="space-y-1.5">
              {allLevels.map((lvl) => {
                const info = DR_SEVERITY_LEVELS[lvl];
                const prob = sev.levelProbabilities
                  ? sev.levelProbabilities[lvl] ?? 0
                  : (sev.probabilities?.[`Level ${lvl} (${info.name})`] ?? 0);
                const pct = Math.round(prob * 100);
                const isWinner = lvl === currentLevel;

                return (
                  <div key={lvl} className="space-y-0.5">
                    <div className="flex justify-between text-[10px]">
                      <span className={`font-semibold ${isWinner ? 'text-red-700 font-bold' : 'text-slate-600'}`}>
                        L{lvl}: {info.name}
                      </span>
                      <span className={`font-mono ${isWinner ? 'text-red-700 font-bold' : 'text-slate-500'}`}>
                        {(prob * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${isWinner ? 'bg-red-600' : 'bg-slate-400'}`}
                        style={{ width: `${Math.max(2, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Clinical Recommendation & Protocol */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
          <div className="flex items-center gap-1.5 font-bold text-slate-900">
            <Info className="w-3.5 h-3.5 text-red-600" />
            <span>Recommended Clinical Protocol</span>
          </div>
          <p className="text-[11px] text-slate-700 leading-relaxed">
            {sev?.recommendation || currentInfo?.clinicalAction || 'Correlate localized lesion segmentations on the Detection and Explainable AI pages with specialist examination.'}
          </p>
          {currentInfo && (
            <div className="pt-1 text-[10px] font-semibold text-red-700 flex items-center gap-1">
              <Calendar className="w-3 h-3 text-red-600" />
              <span>Target Follow-up: {currentInfo.followUp}</span>
            </div>
          )}
        </div>

        {/* Experimental Clinical Disclaimer */}
        <div className="p-3 rounded-lg bg-red-50/50 border border-red-100 text-[10px] text-red-800 leading-tight">
          <span className="font-bold">Clinical Disclaimer:</span> Automated AI severity prediction trained on IDRiD ICDR dataset. Designed for screening assistance only; final diagnosis requires direct ophthalmic evaluation.
        </div>
      </div>
    );
  };

  return (
    <div id="severity-assessment-page" className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 text-xs font-semibold mb-2 border border-red-200">
            <Layers className="w-3.5 h-3.5" />
            <span>Step 4 of Screening Pipeline</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Diabetic Retinopathy Severity Assessment
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            International Clinical Diabetic Retinopathy (ICDR) 5-tier classification scale (Level 0 to 4).
          </p>
        </div>

        <div className="px-3.5 py-1.5 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs font-medium max-w-xs">
          <span className="font-bold">ML Architecture:</span> Separate ordinal classification model output ready for multi-head convolutional backbones.
        </div>
      </div>

      {/* Dual Eye Severity Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {renderEyeSeverityBlock(
          'left',
          'Left Eye (OS) Severity Grading',
          leftEyeImage,
          severityResult.left
        )}
        {renderEyeSeverityBlock(
          'right',
          'Right Eye (OD) Severity Grading',
          rightEyeImage,
          severityResult.right
        )}
      </div>

      {/* Clinical Grade Guide Legend */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Standard ICDR Severity Scale Reference
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {allLevels.map((lvl) => {
            const info = DR_SEVERITY_LEVELS[lvl];
            return (
              <div
                key={lvl}
                className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">Level {lvl}</span>
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: info.color }}
                  />
                </div>
                <p className="text-xs font-semibold text-slate-800">{info.name}</p>
                <p className="text-[10px] text-slate-500 leading-tight">
                  {info.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Action Footer */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-50 text-red-700 flex items-center justify-center shrink-0 border border-red-100">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-slate-800">
              Explainable AI Visual Evidence Next
            </h4>
            <p className="text-[11px] text-slate-500">
              Inspect model attention heatmaps, spatial localization of lesions, and confidence overlays.
            </p>
          </div>
        </div>

        <button
          id="btn-proceed-to-explainability"
          type="button"
          onClick={() => setStep('explainability')}
          className="w-full sm:w-auto px-7 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md shadow-red-600/20 transition-all cursor-pointer"
        >
          <span>CONTINUE TO EXPLAINABLE AI</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
