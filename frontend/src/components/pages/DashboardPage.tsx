import React from 'react';
import {
  UserPlus,
  ScanEye,
  Activity,
  Sparkles,
  ShieldCheck,
  ArrowRight,
  TrendingUp,
  AlertTriangle,
  HeartPulse,
} from 'lucide-react';
import { useScreening } from '../../context/ScreeningContext';

export const DashboardPage: React.FC = () => {
  const { setStep, loadSamplePatient, patient } = useScreening();

  return (
    <div id="dashboard-page" className="max-w-6xl mx-auto space-y-6">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-stone-900 to-red-950 rounded-2xl p-6 sm:p-8 text-white shadow-md relative overflow-hidden border border-slate-800">
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 rounded-full bg-red-600/15 blur-2xl pointer-events-none" />

        <div className="relative z-10 max-w-2xl space-y-3">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/10 text-red-300 text-xs font-semibold backdrop-blur-xs border border-white/15">
            <HeartPulse className="w-3.5 h-3.5 text-red-400" />
            <span>Tele-Ophthalmology AI Screening Platform</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            AI-Powered Diabetic Retinopathy Tele-Screening
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Standardized tele-ophthalmic screening for community health centers. Automated image quality verification, dual-eye abnormality detection, and explainable visual attention maps.
          </p>

          <div className="pt-2 flex flex-wrap gap-3">
            <button
              id="dashboard-btn-start-screening"
              onClick={() => setStep('registration')}
              className="px-5 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-red-600/25 transition-all cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>REGISTER NEW PATIENT</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {patient.name && (
              <button
                id="dashboard-btn-resume"
                onClick={() => setStep('quality')}
                className="px-4 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm border border-white/20 flex items-center gap-2 backdrop-blur-xs transition-all cursor-pointer"
              >
                <span>Continue Screening ({patient.name})</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Quick Demo Presets Card for Evaluators */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-red-600" />
              <span>Instant Clinical Evaluation Presets</span>
            </h2>
            <p className="text-xs text-slate-500">
              Load ready-made patient cases to demo the complete screening pipeline in seconds.
            </p>
          </div>
          <span className="text-[11px] font-semibold text-red-700 bg-red-50 px-2.5 py-0.5 rounded border border-red-200 self-start sm:self-auto">
            1-Click Demo Scenarios
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <button
            id="preset-high-risk"
            onClick={() => {
              loadSamplePatient('high-risk');
              setStep('quality');
            }}
            className="p-3.5 rounded-xl border border-red-200 bg-red-50/40 hover:bg-red-100/60 text-left transition-all group cursor-pointer"
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-red-900">Case A: Moderate NPDR</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-200 text-red-800 font-semibold">
                Level 2
              </span>
            </div>
            <p className="text-[11px] text-slate-600 leading-snug">
              Patient: Rameshwar Verma (58M) • MA, Blot Hemorrhages, Hard Exudates.
            </p>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 mt-2 group-hover:translate-x-0.5 transition-transform">
              Load & Check Quality <ArrowRight className="w-3 h-3" />
            </span>
          </button>

          <button
            id="preset-mild"
            onClick={() => {
              loadSamplePatient('mild');
              setStep('quality');
            }}
            className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/40 hover:bg-amber-100/60 text-left transition-all group cursor-pointer"
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-amber-900">Case B: Mild NPDR</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-200 text-amber-800 font-semibold">
                Level 1
              </span>
            </div>
            <p className="text-[11px] text-slate-600 leading-snug">
              Patient: Sunita Patel (49F) • Sparse Microaneurysms, low lesion load.
            </p>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 mt-2 group-hover:translate-x-0.5 transition-transform">
              Load & Check Quality <ArrowRight className="w-3 h-3" />
            </span>
          </button>

          <button
            id="preset-normal"
            onClick={() => {
              loadSamplePatient('normal');
              setStep('quality');
            }}
            className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/40 hover:bg-emerald-100/60 text-left transition-all group cursor-pointer"
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-emerald-900">Case C: Healthy Retinal Scan</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-200 text-emerald-800 font-semibold">
                Level 0
              </span>
            </div>
            <p className="text-[11px] text-slate-600 leading-snug">
              Patient: Vikramjit Singh (42M) • Intact capillaries, no lesions detected.
            </p>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 mt-2 group-hover:translate-x-0.5 transition-transform">
              Load & Check Quality <ArrowRight className="w-3 h-3" />
            </span>
          </button>
        </div>
      </div>

      {/* Pipeline Architecture Cards */}
      <div>
        <h2 className="text-sm font-bold text-slate-900 mb-3 uppercase tracking-wider text-slate-500">
          Tele-Ophthalmology Screening Workflow
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div
            onClick={() => setStep('registration')}
            className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs hover:border-red-300 transition-all cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-lg bg-red-50 text-red-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform border border-red-100">
              <UserPlus className="w-5 h-5" />
            </div>
            <h3 className="text-xs font-bold text-slate-900">1. Patient Intake</h3>
            <p className="text-[11px] text-slate-500 mt-1 leading-snug">
              Capture name, age, gender, and clinical history with form validation.
            </p>
          </div>

          <div
            onClick={() => setStep('quality')}
            className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs hover:border-red-300 transition-all cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-lg bg-red-50 text-red-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform border border-red-100">
              <ScanEye className="w-5 h-5" />
            </div>
            <h3 className="text-xs font-bold text-slate-900">2. Quality Assessment</h3>
            <p className="text-[11px] text-slate-500 mt-1 leading-snug">
              Sharpness, illumination, and macular field gatekeeping before inference.
            </p>
          </div>

          <div
            onClick={() => setStep('detection')}
            className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs hover:border-red-300 transition-all cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-lg bg-red-50 text-red-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform border border-red-100">
              <Activity className="w-5 h-5" />
            </div>
            <h3 className="text-xs font-bold text-slate-900">3. DR Detection</h3>
            <p className="text-[11px] text-slate-500 mt-1 leading-snug">
              Identifies microaneurysms, blot hemorrhages, and exudate deposits.
            </p>
          </div>

          <div
            onClick={() => setStep('explainability')}
            className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs hover:border-red-300 transition-all cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-lg bg-red-50 text-red-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform border border-red-100">
              <Sparkles className="w-5 h-5" />
            </div>
            <h3 className="text-xs font-bold text-slate-900">4. Explainable AI</h3>
            <p className="text-[11px] text-slate-500 mt-1 leading-snug">
              Grad-CAM attention overlays, zoom controls, and interactive opacity slider.
            </p>
          </div>
        </div>
      </div>

      {/* Field Performance & Protocol Indicators */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span>Rural Health Center Metric</span>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-xl font-extrabold text-slate-900">3,480+ Scans</div>
          <p className="text-[11px] text-slate-500 mt-1">
            Simulated community screenings conducted across 18 rural vision nodes.
          </p>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span>Quality Gate Rejection</span>
            <ShieldCheck className="w-4 h-4 text-red-600" />
          </div>
          <div className="text-xl font-extrabold text-slate-900">11.4% Retakes</div>
          <p className="text-[11px] text-slate-500 mt-1">
            Low-quality blurry images rejected immediately to prevent false negatives.
          </p>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span>Tele-Ophthalmology Link</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl font-extrabold text-slate-900">FastAPI Ready</div>
          <p className="text-[11px] text-slate-500 mt-1">
            Modular REST endpoints ready for PyTorch / ONNX deep learning integration.
          </p>
        </div>
      </div>
    </div>
  );
};
