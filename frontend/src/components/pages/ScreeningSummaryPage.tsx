import React from 'react';
import {
  ClipboardCheck,
  User,
  ScanEye,
  Activity,
  Layers,
  Sparkles,
  FileText,
  RefreshCw,
  ArrowRight,
  CheckCircle2,
  ShieldAlert,
} from 'lucide-react';
import { useScreening } from '../../context/ScreeningContext';

export const ScreeningSummaryPage: React.FC = () => {
  const {
    patient,
    qualityResult,
    detectionResult,
    severityResult,
    referralPriority,
    overallConfidence,
    setStep,
    resetScreening,
  } = useScreening();

  const getPriorityBadge = (priority: 'Low' | 'Medium' | 'High') => {
    switch (priority) {
      case 'High':
        return {
          bg: 'bg-red-50 text-red-700 border-red-200',
          text: 'HIGH PRIORITY REFERRAL',
          desc: 'Urgent ophthalmic consultation recommended within 2-4 weeks.',
        };
      case 'Medium':
        return {
          bg: 'bg-amber-50 text-amber-700 border-amber-200',
          text: 'MEDIUM PRIORITY REFERRAL',
          desc: 'Routine specialist fundus evaluation within 3 months.',
        };
      case 'Low':
      default:
        return {
          bg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
          text: 'LOW PRIORITY (ROUTINE)',
          desc: 'Annual regular eye care screening protocol.',
        };
    }
  };

  const priorityMeta = getPriorityBadge(referralPriority);

  return (
    <div id="screening-summary-page" className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 text-xs font-semibold mb-2 border border-red-200">
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>Step 6 of Screening Pipeline</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Screening Summary
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Comprehensive overview of patient screening findings, image validation, and referral priority.
          </p>
        </div>

        {/* Action Buttons Top */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            id="summary-btn-explain-ai"
            type="button"
            onClick={() => setStep('explainability')}
            className="px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-red-600" />
            <span>Explain AI</span>
          </button>

          <button
            id="summary-btn-view-report"
            type="button"
            onClick={() => setStep('report')}
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm shadow-red-600/20 transition-all cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>GENERATE CLINICAL REPORT</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Referral Priority & Confidence Hero Banner */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="md:col-span-8 bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              REFERRAL PRIORITY (MOCK OUTPUT)
            </span>
            <span
              className={`px-3 py-1 rounded-full text-xs font-black tracking-wide border ${priorityMeta.bg}`}
            >
              {priorityMeta.text}
            </span>
          </div>

          <div>
            <h3 className="text-xl font-extrabold text-slate-900">
              {referralPriority === 'High'
                ? 'Specialist Retinal Care Recommended'
                : referralPriority === 'Medium'
                ? 'Clinical Eye Care Review Advised'
                : 'Routine Annual Screening Pathway'}
            </h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              {priorityMeta.desc} This triage recommendation is an automated prototype output and does not replace in-person slit-lamp bio-microscopy.
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center gap-2 text-[11px] text-slate-500">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>Not a clinically validated referral decision. Requires ophthalmologist confirmation.</span>
          </div>
        </div>

        <div className="md:col-span-4 bg-slate-900 text-white rounded-2xl p-5 shadow-xs border border-slate-800 flex flex-col justify-between space-y-3">
          <span className="text-[11px] font-bold uppercase tracking-wider text-red-300">
            AI Screening Confidence
          </span>
          <div className="space-y-1">
            <div className="text-3xl font-black text-white tracking-tight flex items-baseline gap-1">
              <span>{overallConfidence || 92}%</span>
              <span className="text-xs font-normal text-slate-400">aggregate</span>
            </div>
            <p className="text-[11px] text-slate-300 leading-snug">
              Weighted agreement score between feature localization and ordinal classification models.
            </p>
          </div>
          <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
            <div
              className="bg-red-600 h-2 rounded-full"
              style={{ width: `${overallConfidence || 92}%` }}
            />
          </div>
        </div>
      </div>

      {/* Grid of 4 Structured Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Section 1: PATIENT DETAILS */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <User className="w-4 h-4 text-red-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Patient Details
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                Patient Name
              </span>
              <span className="font-bold text-slate-900 text-sm">{patient.name || 'Not provided'}</span>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                Age & Gender
              </span>
              <span className="font-bold text-slate-900 text-sm">
                {patient.age} yrs • {patient.gender}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                Screening ID
              </span>
              <span className="font-mono font-semibold text-slate-700">{patient.id}</span>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                Screening Date
              </span>
              <span className="font-medium text-slate-700">{patient.screeningDate}</span>
            </div>
          </div>
        </div>

        {/* Section 2: IMAGE QUALITY */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <ScanEye className="w-4 h-4 text-red-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Image Quality Status
            </h3>
          </div>

          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-800">Left Eye (OS) Quality</span>
                <p className="text-[11px] text-slate-500">Sharpness, illumination & field</p>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>{qualityResult.left?.status || 'GOOD'}</span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-800">Right Eye (OD) Quality</span>
                <p className="text-[11px] text-slate-500">Sharpness, illumination & field</p>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>{qualityResult.right?.status || 'GOOD'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: DETECTED FINDINGS */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Activity className="w-4 h-4 text-red-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Detected Findings (Both Eyes)
            </h3>
          </div>

          <div className="space-y-2">
            {[
              {
                name: 'Microaneurysms',
                left: detectionResult.left?.findings.find((f) => f.id === 'microaneurysms')?.detected,
                right: detectionResult.right?.findings.find((f) => f.id === 'microaneurysms')?.detected,
              },
              {
                name: 'Hemorrhages',
                left: detectionResult.left?.findings.find((f) => f.id === 'hemorrhages')?.detected,
                right: detectionResult.right?.findings.find((f) => f.id === 'hemorrhages')?.detected,
              },
              {
                name: 'Exudates',
                left: detectionResult.left?.findings.find((f) => f.id === 'exudates')?.detected,
                right: detectionResult.right?.findings.find((f) => f.id === 'exudates')?.detected,
              },
            ].map((row, idx) => (
              <div
                key={idx}
                className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs"
              >
                <span className="font-bold text-slate-800">{row.name}</span>
                <div className="flex items-center gap-3">
                  <span className="text-[11px] text-slate-600">
                    OS (L):{' '}
                    <strong className={row.left ? 'text-red-700' : 'text-slate-500'}>
                      {row.left ? 'Detected' : 'Not Detected'}
                    </strong>
                  </span>
                  <span className="text-slate-300">•</span>
                  <span className="text-[11px] text-slate-600">
                    OD (R):{' '}
                    <strong className={row.right ? 'text-red-700' : 'text-slate-500'}>
                      {row.right ? 'Detected' : 'Not Detected'}
                    </strong>
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Section 4: SEVERITY RESULTS */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Layers className="w-4 h-4 text-red-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Severity Assessment
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                Left Eye (OS)
              </span>
              <div className="text-base font-extrabold text-slate-900">
                {severityResult.left?.isAvailable && severityResult.left?.level !== null
                  ? `Level ${severityResult.left.level}`
                  : 'Unavailable'}
              </div>
              <p className="text-xs font-bold text-amber-800">
                {severityResult.left?.name || 'Lesion Segmentation Only'}
              </p>
              <p className="text-[10px] text-slate-500 font-mono">
                {severityResult.left?.isAvailable
                  ? `Conf: ${severityResult.left?.confidence.toFixed(1)}%`
                  : 'Pending Classifier Head'}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                Right Eye (OD)
              </span>
              <div className="text-base font-extrabold text-slate-900">
                {severityResult.right?.isAvailable && severityResult.right?.level !== null
                  ? `Level ${severityResult.right.level}`
                  : 'Unavailable'}
              </div>
              <p className="text-xs font-bold text-amber-800">
                {severityResult.right?.name || 'Lesion Segmentation Only'}
              </p>
              <p className="text-[10px] text-slate-500 font-mono">
                {severityResult.right?.isAvailable
                  ? `Conf: ${severityResult.right?.confidence.toFixed(1)}%`
                  : 'Pending Classifier Head'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Action Footer */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <button
          id="btn-summary-new-screening"
          type="button"
          onClick={resetScreening}
          className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <RefreshCw className="w-4 h-4 text-slate-500" />
          <span>Start New Screening</span>
        </button>

        <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
          <button
            id="btn-summary-explain"
            type="button"
            onClick={() => setStep('explainability')}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-800 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-red-600" />
            <span>Explain AI Evidence</span>
          </button>

          <button
            id="btn-summary-view-final-report"
            type="button"
            onClick={() => setStep('report')}
            className="w-full sm:w-auto px-7 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md shadow-red-600/20 transition-all cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            <span>GENERATE CLINICAL REPORT</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
