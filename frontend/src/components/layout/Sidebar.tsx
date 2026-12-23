import React from 'react';
import {
  LayoutDashboard,
  UserPlus,
  ScanEye,
  Activity,
  Layers,
  Sparkles,
  ClipboardCheck,
  FileText,
  Lock,
  Check,
  X,
} from 'lucide-react';
import { useScreening } from '../../context/ScreeningContext';
import { ScreeningStep } from '../../types';

interface SidebarItem {
  id: ScreeningStep;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
}

interface SidebarProps {
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isMobileOpen, onCloseMobile }) => {
  const { currentStep, setStep, canAccessStep, patient, qualityResult, detectionResult } = useScreening();

  const navItems: SidebarItem[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      description: 'Overview & telemetry',
    },
    {
      id: 'registration',
      label: 'Patient Registration',
      icon: UserPlus,
      description: 'Demographics & vitals',
    },
    {
      id: 'quality',
      label: 'Image Quality',
      icon: ScanEye,
      description: 'Clarity & focus check',
    },
    {
      id: 'detection',
      label: 'DR Detection',
      icon: Activity,
      description: 'MA, Hemorrhages, Exudates',
    },
    {
      id: 'severity',
      label: 'Severity Assessment',
      icon: Layers,
      description: 'ICDR Level 0–4 scale',
    },
    {
      id: 'explainability',
      label: 'Explainable AI',
      icon: Sparkles,
      description: 'Visual heatmaps & Grad-CAM',
    },
    {
      id: 'summary',
      label: 'Screening Summary',
      icon: ClipboardCheck,
      description: 'Aggregated findings',
    },
    {
      id: 'report',
      label: 'Final Report',
      icon: FileText,
      description: 'Printable medical PDF',
    },
  ];

  const getItemBadge = (step: ScreeningStep) => {
    if (step === 'registration') {
      return patient.name ? (
        <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-[10px]">
          <Check className="w-3 h-3" />
        </span>
      ) : null;
    }
    if (step === 'quality') {
      return qualityResult.passed ? (
        <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-[10px]">
          <Check className="w-3 h-3" />
        </span>
      ) : null;
    }
    if (step === 'detection') {
      return detectionResult.left ? (
        <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-[10px]">
          <Check className="w-3 h-3" />
        </span>
      ) : null;
    }
    return null;
  };

  const handleNavClick = (step: ScreeningStep) => {
    if (canAccessStep(step)) {
      setStep(step);
      if (onCloseMobile) onCloseMobile();
    }
  };

  const sidebarContent = (
    <div className="p-4 flex flex-col">
      <div>
        <div className="flex items-center justify-between px-3 mb-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Screening Pipeline
          </p>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="md:hidden p-1 rounded-md text-slate-400 hover:text-red-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentStep === item.id;
            const isUnlocked = canAccessStep(item.id);
            const badge = getItemBadge(item.id);

            return (
              <button
                key={item.id}
                id={`sidebar-nav-${item.id}`}
                onClick={() => handleNavClick(item.id)}
                disabled={!isUnlocked}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all ${
                  isActive
                    ? 'bg-red-50/90 text-red-950 font-bold shadow-xs border-l-4 border-red-600 ring-1 ring-red-100'
                    : isUnlocked
                    ? 'text-slate-700 hover:bg-slate-50 hover:text-red-700 cursor-pointer'
                    : 'text-slate-300 cursor-not-allowed opacity-50'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                      isActive
                        ? 'bg-red-600 text-white shadow-xs'
                        : isUnlocked
                        ? 'bg-slate-100 text-slate-600'
                        : 'bg-slate-100 text-slate-300'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="truncate">
                    <p className="text-xs leading-none truncate">{item.label}</p>
                    <p className="text-[10px] text-slate-400 font-normal truncate mt-1">
                      {item.description}
                    </p>
                  </div>
                </div>

                <div>
                  {!isUnlocked ? (
                    <Lock className="w-3.5 h-3.5 text-slate-300" />
                  ) : badge ? (
                    badge
                  ) : null}
                </div>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside
        id="main-app-sidebar"
        className="w-64 bg-white border-r border-slate-200 shrink-0 hidden md:flex flex-col print:hidden sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto no-scrollbar shadow-xs"
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
          />
          <div className="relative w-72 max-w-[80vw] bg-white h-full shadow-2xl flex flex-col z-10 overflow-y-auto">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};

