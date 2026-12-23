import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  PatientInfo,
  QualityAssessmentResult,
  EyeDetectionResult,
  EyeSeverityResult,
  ReferralPriority,
  ScreeningStep,
  EyeSide,
} from '../types';
import { ScreeningService } from '../services/screeningService';
import { SAMPLE_DR_MODERATE, SAMPLE_DR_MILD } from '../utils/sampleImages';

interface UserAuth {
  isAuthenticated: boolean;
  name: string;
  role: string;
  healthCenter: string;
}

interface ScreeningContextType {
  user: UserAuth;
  currentStep: ScreeningStep;
  patient: PatientInfo;
  leftEyeImage: string | null;
  rightEyeImage: string | null;
  qualityResult: QualityAssessmentResult;
  isCheckingQuality: boolean;
  qualityErrorMsg: string | null;
  detectionResult: {
    left: EyeDetectionResult | null;
    right: EyeDetectionResult | null;
  };
  isDetecting: boolean;
  severityResult: {
    left: EyeSeverityResult | null;
    right: EyeSeverityResult | null;
  };
  isAssessingSeverity: boolean;
  referralPriority: ReferralPriority;
  overallConfidence: number;
  activeExplainEye: EyeSide;
  rawBackendData: { left: any; right: any } | null;
  // Methods
  login: (email: string, pass: string) => boolean;
  demoLogin: () => void;
  logout: () => void;
  setStep: (step: ScreeningStep) => void;
  updatePatient: (info: Partial<PatientInfo>) => void;
  clearPatient: () => void;
  loadSamplePatient: (caseType: 'high-risk' | 'mild' | 'normal') => void;
  setEyeImage: (eye: EyeSide, dataUrl: string | null) => void;
  removeEyeImage: (eye: EyeSide) => void;
  runQualityCheck: () => Promise<boolean>;
  runDRDetection: () => Promise<void>;
  runSeverityAssessment: () => Promise<void>;
  setActiveExplainEye: (eye: EyeSide) => void;
  resetScreening: () => void;
  canAccessStep: (step: ScreeningStep) => boolean;
}

const defaultPatient: PatientInfo = {
  id: '',
  name: '',
  age: '',
  gender: '',
  phone: '',
  diabetesDurationYears: '',
  bloodSugarMgDl: '',
  screeningDate: new Date().toISOString().split('T')[0],
  screeningCenter: 'Primary Health Center - Tele-Retina Unit #4',
};

const defaultQualityResult: QualityAssessmentResult = {
  left: null,
  right: null,
  passed: false,
};

const ScreeningContext = createContext<ScreeningContextType | undefined>(undefined);

export const ScreeningProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserAuth>({
    isAuthenticated: false,
    name: 'Dr. Ananya Roy',
    role: 'Ophthalmic Screener & Tele-Consultant',
    healthCenter: 'National Rural Health Mission - Vision Center #104',
  });

  const [currentStep, setCurrentStep] = useState<ScreeningStep>('login');
  const [patient, setPatient] = useState<PatientInfo>(defaultPatient);
  const [leftEyeImage, setLeftEyeImage] = useState<string | null>(null);
  const [rightEyeImage, setRightEyeImage] = useState<string | null>(null);

  const [qualityResult, setQualityResult] = useState<QualityAssessmentResult>(defaultQualityResult);
  const [isCheckingQuality, setIsCheckingQuality] = useState(false);
  const [qualityErrorMsg, setQualityErrorMsg] = useState<string | null>(null);

  const [detectionResult, setDetectionResult] = useState<{
    left: EyeDetectionResult | null;
    right: EyeDetectionResult | null;
  }>({ left: null, right: null });
  const [isDetecting, setIsDetecting] = useState(false);

  const [severityResult, setSeverityResult] = useState<{
    left: EyeSeverityResult | null;
    right: EyeSeverityResult | null;
  }>({ left: null, right: null });
  const [isAssessingSeverity, setIsAssessingSeverity] = useState(false);

  const [referralPriority, setReferralPriority] = useState<ReferralPriority>('Low');
  const [overallConfidence, setOverallConfidence] = useState<number>(0);
  const [activeExplainEye, setActiveExplainEye] = useState<EyeSide>('left');
  const [rawBackendData, setRawBackendData] = useState<{ left: any; right: any } | null>(null);

  // Load sample patient for quick demo during presentation
  const loadSamplePatient = (caseType: 'high-risk' | 'mild' | 'normal') => {
    if (caseType === 'high-risk') {
      setPatient({
        id: `PT-${Math.floor(10000 + Math.random() * 90000)}`,
        name: 'Rameshwar Lal Verma',
        age: 58,
        gender: 'Male',
        phone: '+91 98451 22890',
        diabetesDurationYears: 12,
        bloodSugarMgDl: 218,
        screeningDate: new Date().toISOString().split('T')[0],
        screeningCenter: 'Community Health Center, Block B, Sitapur',
      });
      setLeftEyeImage(SAMPLE_DR_MODERATE);
      setRightEyeImage(SAMPLE_DR_MODERATE);
    } else if (caseType === 'mild') {
      setPatient({
        id: `PT-${Math.floor(10000 + Math.random() * 90000)}`,
        name: 'Sunita Devi Patel',
        age: 49,
        gender: 'Female',
        phone: '+91 94150 83921',
        diabetesDurationYears: 5,
        bloodSugarMgDl: 165,
        screeningDate: new Date().toISOString().split('T')[0],
        screeningCenter: 'Primary Health Center, Chanderi Rural Hub',
      });
      setLeftEyeImage(SAMPLE_DR_MILD);
      setRightEyeImage(SAMPLE_DR_MILD);
    } else {
      setPatient({
        id: `PT-${Math.floor(10000 + Math.random() * 90000)}`,
        name: 'Vikramjit Singh',
        age: 42,
        gender: 'Male',
        phone: '+91 98722 41190',
        diabetesDurationYears: 2,
        bloodSugarMgDl: 128,
        screeningDate: new Date().toISOString().split('T')[0],
        screeningCenter: 'Vision Center #12, Mohali District',
      });
      setLeftEyeImage(SAMPLE_DR_MILD);
      setRightEyeImage(SAMPLE_DR_MILD);
    }
    // Reset subsequent states when changing patient
    setQualityResult(defaultQualityResult);
    setQualityErrorMsg(null);
    setDetectionResult({ left: null, right: null });
    setSeverityResult({ left: null, right: null });
  };

  const login = (email: string, pass: string): boolean => {
    if (email && pass) {
      setUser((prev) => ({
        ...prev,
        isAuthenticated: true,
      }));
      setCurrentStep('registration');
      return true;
    }
    return false;
  };

  const demoLogin = () => {
    setUser({
      isAuthenticated: true,
      name: 'Dr. Ananya Roy (Demo Screener)',
      role: 'Tele-Ophthalmology Healthcare Officer',
      healthCenter: 'National Rural Health Mission - Vision Unit #104',
    });
    // Initialize blank patient if empty
    if (!patient.name) {
      setPatient({
        id: `PT-${Math.floor(10000 + Math.random() * 90000)}`,
        name: '',
        age: '',
        gender: '',
        phone: '',
        diabetesDurationYears: '',
        bloodSugarMgDl: '',
        screeningDate: new Date().toISOString().split('T')[0],
        screeningCenter: 'Primary Health Center - Tele-Retina Unit #4',
      });
    }
    setCurrentStep('registration');
  };

  const logout = () => {
    setUser((prev) => ({ ...prev, isAuthenticated: false }));
    setCurrentStep('login');
  };

  const updatePatient = (info: Partial<PatientInfo>) => {
    setPatient((prev) => ({ ...prev, ...info }));
  };

  const clearPatient = () => {
    setPatient({
      ...defaultPatient,
      id: `PT-${Math.floor(10000 + Math.random() * 90000)}`,
      screeningDate: new Date().toISOString().split('T')[0],
    });
  };

  const setEyeImage = (eye: EyeSide, dataUrl: string | null) => {
    if (eye === 'left') {
      setLeftEyeImage(dataUrl);
    } else {
      setRightEyeImage(dataUrl);
    }
    // When an image is replaced or updated, invalidate prior quality checks and downstream results
    setQualityResult(defaultQualityResult);
    setQualityErrorMsg(null);
    setDetectionResult({ left: null, right: null });
    setSeverityResult({ left: null, right: null });
  };

  const removeEyeImage = (eye: EyeSide) => {
    setEyeImage(eye, null);
  };

  const runQualityCheck = async (): Promise<boolean> => {
    if (!leftEyeImage || !rightEyeImage) {
      setQualityErrorMsg('Both Left Eye and Right Eye retinal images must be uploaded before quality evaluation.');
      return false;
    }

    setIsCheckingQuality(true);
    setQualityErrorMsg(null);

    try {
      const res = await ScreeningService.checkQuality(leftEyeImage, rightEyeImage, patient.id);
      setQualityResult(res);

      if (!res.passed) {
        const msg = (res.left?.status === 'BAD' ? res.left.message : res.right?.message) ||
          'Please re-upload the low-quality retinal image before continuing.';
        setQualityErrorMsg(msg);
        return false;
      }
      return true;
    } catch (err: any) {
      setQualityErrorMsg(err?.message || 'Quality checking error occurred. Please verify backend server and try again.');
      return false;
    } finally {
      setIsCheckingQuality(false);
    }
  };

  const runDRDetection = async () => {
    if (!qualityResult.passed || !leftEyeImage || !rightEyeImage) return;

    setIsDetecting(true);
    try {
      const results = await ScreeningService.detectAbnormalities(leftEyeImage, rightEyeImage, patient.id);
      setDetectionResult({ left: results.left, right: results.right });
      setRawBackendData(results.rawBackend || null);

      // Also proactively compute severity and confidence ready for next step using raw backend data
      const sev = await ScreeningService.assessSeverity(results.left, results.right, results.rawBackend);
      setSeverityResult({ left: sev.left, right: sev.right });
      setReferralPriority(sev.referralPriority);
      setOverallConfidence(sev.overallConfidence);
    } catch (err: any) {
      console.error('DR Detection error:', err);
    } finally {
      setIsDetecting(false);
    }
  };

  const runSeverityAssessment = async () => {
    if (!detectionResult.left || !detectionResult.right) return;

    setIsAssessingSeverity(true);
    try {
      const sev = await ScreeningService.assessSeverity(
        detectionResult.left,
        detectionResult.right,
        rawBackendData || undefined
      );
      setSeverityResult({ left: sev.left, right: sev.right });
      setReferralPriority(sev.referralPriority);
      setOverallConfidence(sev.overallConfidence);
    } finally {
      setIsAssessingSeverity(false);
    }
  };

  const resetScreening = () => {
    clearPatient();
    setLeftEyeImage(null);
    setRightEyeImage(null);
    setQualityResult(defaultQualityResult);
    setQualityErrorMsg(null);
    setDetectionResult({ left: null, right: null });
    setSeverityResult({ left: null, right: null });
    setRawBackendData(null);
    setReferralPriority('Low');
    setOverallConfidence(0);
    setCurrentStep('registration');
  };

  const canAccessStep = (step: ScreeningStep): boolean => {
    if (step === 'login') return true;
    if (!user.isAuthenticated) return false;
    if (step === 'dashboard' || step === 'registration') return true;

    // Check if patient info is entered
    const isPatientValid = Boolean(patient.name.trim() && patient.age && patient.gender);
    if (step === 'quality') return isPatientValid;

    // Image quality check passed
    const isQualityPassed = Boolean(leftEyeImage && rightEyeImage && qualityResult.passed);
    if (step === 'detection') return isPatientValid && isQualityPassed;

    // DR detection ran
    const isDetectionDone = Boolean(detectionResult.left && detectionResult.right);
    if (step === 'severity') return isPatientValid && isQualityPassed && isDetectionDone;
    if (step === 'explainability') return isPatientValid && isQualityPassed && isDetectionDone;
    if (step === 'summary' || step === 'report') {
      return isPatientValid && isQualityPassed && isDetectionDone && Boolean(severityResult.left);
    }

    return true;
  };

  const setStep = (step: ScreeningStep) => {
    if (canAccessStep(step)) {
      setCurrentStep(step);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Generate patient ID if blank
  useEffect(() => {
    if (!patient.id) {
      setPatient((prev) => ({
        ...prev,
        id: `PT-${Math.floor(10000 + Math.random() * 90000)}`,
      }));
    }
  }, [patient.id]);

  return (
    <ScreeningContext.Provider
      value={{
        user,
        currentStep,
        patient,
        leftEyeImage,
        rightEyeImage,
        qualityResult,
        isCheckingQuality,
        qualityErrorMsg,
        detectionResult,
        isDetecting,
        severityResult,
        isAssessingSeverity,
        referralPriority,
        overallConfidence,
        activeExplainEye,
        rawBackendData,
        login,
        demoLogin,
        logout,
        setStep,
        updatePatient,
        clearPatient,
        loadSamplePatient,
        setEyeImage,
        removeEyeImage,
        runQualityCheck,
        runDRDetection,
        runSeverityAssessment,
        setActiveExplainEye,
        resetScreening,
        canAccessStep,
      }}
    >
      {children}
    </ScreeningContext.Provider>
  );
};

export const useScreening = () => {
  const context = useContext(ScreeningContext);
  if (!context) {
    throw new Error('useScreening must be used within a ScreeningProvider');
  }
  return context;
};
