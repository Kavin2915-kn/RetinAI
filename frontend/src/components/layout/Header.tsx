import React, { useState } from 'react';
import { Eye, UserCheck, RefreshCw, LogOut, Stethoscope, ChevronRight, Menu, X } from 'lucide-react';
import { useScreening } from '../../context/ScreeningContext';
import { ScreeningStep } from '../../types';

interface HeaderProps {
  onToggleMobileMenu?: () => void;
  isMobileMenuOpen?: boolean;
}

export const Header: React.FC<HeaderProps> = ({ onToggleMobileMenu, isMobileMenuOpen }) => {
  const {
    user,
    currentStep,
    setStep,
    patient,
    logout,
    resetScreening,
    canAccessStep,
  } = useScreening();

  const stepsList: { key: ScreeningStep; label: string; short: string }[] = [
    { key: 'registration', label: 'Patient Registration', short: 'Patient' },
    { key: 'quality', label: 'Image Quality', short: 'Quality' },
    { key: 'detection', label: 'DR Detection', short: 'Detection' },
    { key: 'severity', label: 'Severity Assessment', short: 'Severity' },
    { key: 'explainability', label: 'Explain AI', short: 'Explain' },
    { key: 'summary', label: 'Summary', short: 'Summary' },
    { key: 'report', label: 'Final Report', short: 'Report' },
  ];

  const getStepStatus = (stepKey: ScreeningStep) => {
    const isCurrent = currentStep === stepKey;
    const isAccessible = canAccessStep(stepKey);
    return { isCurrent, isAccessible };
  };

  return (
    <header
      id="main-app-header"
      className="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-xs print:hidden"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Mobile menu button + Brand Info */}
          <div className="flex items-center gap-3 shrink-0">
            {onToggleMobileMenu && (
              <button
                type="button"
                id="mobile-nav-toggle"
                onClick={onToggleMobileMenu}
                className="md:hidden p-2 rounded-lg text-slate-600 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                title="Toggle Menu"
              >
                {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            )}

            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-red-700 via-red-600 to-rose-600 flex items-center justify-center text-white shadow-sm ring-2 ring-red-100 shrink-0">
              <Eye className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-bold text-slate-900 text-base sm:text-lg tracking-tight leading-none block">
                RetinAI<span className="text-red-600">.dr</span>
              </span>
              <p className="text-xs text-slate-500 font-medium leading-none mt-1">
                AI-Powered Diabetic Retinopathy Screening
              </p>
            </div>
          </div>

          {/* Active Patient Pill */}
          <div className="hidden lg:flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-slate-50 border border-slate-200">
            <div className="w-6 h-6 rounded-full bg-red-100 flex items-center justify-center text-red-700">
              <UserCheck className="w-3.5 h-3.5" />
            </div>
            <div className="text-xs">
              {patient.name ? (
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-slate-800">{patient.name}</span>
                  <span className="text-slate-400">•</span>
                  <span className="text-slate-600">
                    {patient.age ? `${patient.age}y` : ''} {patient.gender ? `(${patient.gender[0]})` : ''}
                  </span>
                  <span className="text-slate-400">•</span>
                  <span className="text-slate-500 font-mono text-[11px]">{patient.id}</span>
                </div>
              ) : (
                <span className="text-slate-400 italic">No patient selected</span>
              )}
            </div>
          </div>

          {/* User Profile & Actions */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Reset Screening Button */}
            <button
              id="header-btn-reset"
              onClick={resetScreening}
              title="Reset current screening session"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-red-50 hover:border-red-200 text-slate-700 hover:text-red-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-slate-500 hover:text-red-600" />
              <span className="hidden sm:inline">New Screening</span>
            </button>

            {/* Screener Badge */}
            <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-200 text-right">
              <div className="w-8 h-8 rounded-full bg-red-50 border border-red-100 flex items-center justify-center text-red-700">
                <Stethoscope className="w-4 h-4" />
              </div>
              <div className="leading-tight text-left">
                <p className="text-xs font-semibold text-slate-800 line-clamp-1">{user.name}</p>
                <p className="text-[10px] text-slate-500 font-medium">Tele-Ophthalmology</p>
              </div>
            </div>

            {/* Logout Button */}
            <button
              id="header-btn-logout"
              onClick={logout}
              title="Sign Out"
              className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Stepper Progress Bar */}
        <div className="hidden md:flex items-center justify-between py-2 border-t border-slate-100 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 w-full max-w-5xl mx-auto">
            {stepsList.map((st, idx) => {
              const { isCurrent, isAccessible } = getStepStatus(st.key);
              return (
                <React.Fragment key={st.key}>
                  <button
                    id={`step-indicator-${st.key}`}
                    onClick={() => isAccessible && setStep(st.key)}
                    disabled={!isAccessible}
                    className={`flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium transition-all whitespace-nowrap ${
                      isCurrent
                        ? 'bg-red-600 text-white shadow-xs font-bold'
                        : isAccessible
                        ? 'text-slate-700 hover:bg-red-50 hover:text-red-900 cursor-pointer'
                        : 'text-slate-300 cursor-not-allowed'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold ${
                        isCurrent
                          ? 'bg-white text-red-700'
                          : isAccessible
                          ? 'bg-red-100 text-red-800'
                          : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span>{st.label}</span>
                  </button>

                  {idx < stepsList.length - 1 && (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </div>
    </header>
  );
};

