import React, { useState } from 'react';
import { ScreeningProvider, useScreening } from './context/ScreeningContext';
import { Header } from './components/layout/Header';
import { Sidebar } from './components/layout/Sidebar';
import { LoginPage } from './components/pages/LoginPage';
import { DashboardPage } from './components/pages/DashboardPage';
import { PatientRegistrationPage } from './components/pages/PatientRegistrationPage';
import { ImageQualityPage } from './components/pages/ImageQualityPage';
import { DRDetectionPage } from './components/pages/DRDetectionPage';
import { SeverityAssessmentPage } from './components/pages/SeverityAssessmentPage';
import { ExplainableAIPage } from './components/pages/ExplainableAIPage';
import { ScreeningSummaryPage } from './components/pages/ScreeningSummaryPage';
import { FinalReportPage } from './components/pages/FinalReportPage';

const MainLayout: React.FC = () => {
  const { user, currentStep } = useScreening();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // If not logged in, show Login Page
  if (!user.isAuthenticated || currentStep === 'login') {
    return <LoginPage />;
  }

  const renderActiveStep = () => {
    switch (currentStep) {
      case 'dashboard':
        return <DashboardPage />;
      case 'registration':
        return <PatientRegistrationPage />;
      case 'quality':
        return <ImageQualityPage />;
      case 'detection':
        return <DRDetectionPage />;
      case 'severity':
        return <SeverityAssessmentPage />;
      case 'explainability':
        return <ExplainableAIPage />;
      case 'summary':
        return <ScreeningSummaryPage />;
      case 'report':
        return <FinalReportPage />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col text-slate-900 font-sans antialiased selection:bg-red-600 selection:text-white">
      {/* Main Top Header with Patient Info & Progress */}
      <Header
        onToggleMobileMenu={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        isMobileMenuOpen={isMobileMenuOpen}
      />

      {/* Main Content Area: Sidebar + Active Step Container */}
      <div className="flex-1 flex max-w-7xl w-full mx-auto relative">
        <Sidebar
          isMobileOpen={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
        />

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
          {renderActiveStep()}
        </main>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <ScreeningProvider>
      <MainLayout />
    </ScreeningProvider>
  );
}

