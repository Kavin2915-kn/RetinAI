import React, { useState } from 'react';
import { Eye, Lock, Mail, ArrowRight, ShieldCheck, Sparkles, AlertCircle, Building2, Stethoscope } from 'lucide-react';
import { useScreening } from '../../context/ScreeningContext';

export const LoginPage: React.FC = () => {
  const { login, demoLogin } = useScreening();
  const [email, setEmail] = useState('screener@ruralhealth.gov.in');
  const [password, setPassword] = useState('demo1234');
  const [error, setError] = useState<string | null>(null);
  const [showForgotModal, setShowForgotModal] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setError('Please enter both Email / Username and Password.');
      return;
    }
    const success = login(email, password);
    if (!success) {
      setError('Invalid credentials. Please use Demo Login for prototype evaluation.');
    }
  };

  return (
    <div
      id="login-page-container"
      className="min-h-screen bg-gradient-to-br from-slate-900 via-stone-900 to-rose-950 flex flex-col justify-between p-4 sm:p-6 lg:p-8 relative overflow-hidden"
    >
      {/* Background Decorative Rings */}
      <div className="absolute top-0 right-0 -mr-32 -mt-32 w-96 h-96 rounded-full bg-red-600/10 blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 -ml-32 -mb-32 w-96 h-96 rounded-full bg-rose-600/10 blur-3xl pointer-events-none" />

      {/* Header bar */}
      <div className="max-w-6xl w-full mx-auto flex items-center justify-between z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-red-700 to-rose-600 flex items-center justify-center text-white shadow-lg ring-1 ring-white/20">
            <Eye className="w-5 h-5" />
          </div>
          <div>
            <span className="font-bold text-white text-lg tracking-tight">
              RetinAI<span className="text-red-500">.dr</span>
            </span>
            <span className="block text-[11px] text-rose-200/80 font-medium">
              National Tele-Ophthalmology Program
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs text-rose-200 font-medium">
          <Sparkles className="w-3.5 h-3.5 text-rose-300" />
          <span>AI-Powered Tele-Screening Platform</span>
        </div>
      </div>

      {/* Main Login Section */}
      <div className="max-w-5xl w-full mx-auto my-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center z-10 py-6">
        {/* Left Side: Medical AI Overview & Graphic */}
        <div className="lg:col-span-6 text-white space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-500/15 border border-red-400/30 text-red-300 text-xs font-semibold tracking-wide">
            <Building2 className="w-3.5 h-3.5" />
            Rural Health & Primary Care Tele-Screening
          </div>

          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-tight">
              AI-Powered Diabetic Retinopathy <span className="text-transparent bg-clip-text bg-gradient-to-r from-red-400 to-rose-300">Screening</span>
            </h1>
            <p className="text-lg text-slate-300 font-normal leading-relaxed">
              Explainable AI for Rural Healthcare • Early Detection to Prevent Preventable Blindness
            </p>
          </div>

          {/* Key pillars */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 backdrop-blur-xs space-y-1">
              <div className="flex items-center gap-2 text-red-400 font-semibold text-xs">
                <ShieldCheck className="w-4 h-4" />
                Image Quality Verification
              </div>
              <p className="text-[11px] text-slate-300 leading-snug">
                Automated sharpness, illumination, and field visibility checks before AI inference.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 backdrop-blur-xs space-y-1">
              <div className="flex items-center gap-2 text-rose-300 font-semibold text-xs">
                <Stethoscope className="w-4 h-4" />
                Explainable Attention
              </div>
              <p className="text-[11px] text-slate-300 leading-snug">
                Visual heatmaps highlighting microaneurysms, hemorrhages, and exudate clusters.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-400">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>Prototype ready for FastAPI & PyTorch / TensorFlow backend connectivity.</span>
          </div>
        </div>

        {/* Right Side: Professional Card Layout */}
        <div className="lg:col-span-6 max-w-md w-full mx-auto">
          <div className="bg-white rounded-2xl shadow-2xl p-6 sm:p-8 border border-slate-100 relative">
            <div className="text-center space-y-1.5 mb-6">
              <div className="w-12 h-12 rounded-xl bg-red-50 border border-red-100 flex items-center justify-center text-red-700 mx-auto mb-2">
                <Eye className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                Screener Portal Login
              </h2>
              <p className="text-xs text-slate-500">
                Sign in to initiate patient screening and retinal evaluation
              </p>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Email or Health Center ID
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    id="login-input-email"
                    type="text"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="screener@ruralhealth.gov.in"
                    className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-red-500 focus:border-transparent transition-all"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(true)}
                    className="text-[11px] text-red-600 hover:text-red-800 font-medium cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    id="login-input-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-red-500 focus:border-transparent transition-all"
                  />
                </div>
              </div>

              <div className="space-y-2.5 pt-2">
                <button
                  id="btn-login-submit"
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold shadow-md shadow-red-600/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <span>Sign In as Screener</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  id="btn-demo-login"
                  type="button"
                  onClick={demoLogin}
                  className="w-full py-2.5 px-4 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-300 text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-red-600" />
                  <span>Instant Demo Login (Evaluator Access)</span>
                </button>
              </div>
            </form>

            <div className="mt-6 pt-4 border-t border-slate-100 text-center">
              <p className="text-[11px] text-slate-500">
                Authorized field screeners and accredited tele-health operators only.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="max-w-6xl w-full mx-auto text-center text-xs text-slate-400 z-10">
        <p>Smart India Hackathon 2026 • AI-Powered Retinal Screening Prototype • Tele-Medicine Framework</p>
      </div>

      {/* Forgot Password Modal (UI only) */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-red-100 text-red-700 flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Password Recovery</h3>
                <p className="text-xs text-slate-500">Tele-Health Operator Helpdesk</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              In this prototype environment, passkey reset is managed by the District Health Mission admin. For demo testing, please use the <strong>Instant Demo Login</strong> button.
            </p>
            <button
              onClick={() => setShowForgotModal(false)}
              className="w-full py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
            >
              Return to Login
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
