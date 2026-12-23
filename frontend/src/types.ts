export type Gender = 'Male' | 'Female' | 'Other' | 'Prefer not to say';

export interface PatientInfo {
  id: string;
  name: string;
  age: number | '';
  gender: Gender | '';
  phone?: string;
  diabetesDurationYears?: number | '';
  bloodSugarMgDl?: number | '';
  screeningDate: string;
  screeningCenter: string;
}

export type EyeSide = 'left' | 'right';

export interface EyeImageQuality {
  focusScore: number; // 0-100
  illuminationScore: number; // 0-100
  fieldVisibilityScore: number; // 0-100
  status: 'GOOD' | 'BAD';
  message: string;
  classification?: 'FUNDUS' | 'NON_FUNDUS' | string;
  confidence?: number;
  modelStatus?: string;
}

export interface QualityAssessmentResult {
  left: EyeImageQuality | null;
  right: EyeImageQuality | null;
  checkedAt?: string;
  passed: boolean;
}

export interface RetinalFinding {
  id: 'microaneurysms' | 'hemorrhages' | 'exudates' | 'hard_exudates' | 'soft_exudates' | string;
  name: string;
  detected: boolean;
  confidence: number; // 0 - 100%
  description: string;
  countEstimated?: number;
}

export interface EyeDetectionResult {
  findings: RetinalFinding[];
  analyzedAt: string;
  overallLesionLoad: 'None' | 'Mild' | 'Moderate' | 'High';
}

export type DRSeverityLevel = 0 | 1 | 2 | 3 | 4 | null;
export type DRSeverityStatus = 'available' | 'unavailable' | 'experimental';

export interface DRSeverityInfo {
  level: DRSeverityLevel;
  name: string;
  shortCode: string;
  description: string;
  color: string;
  badgeBg: string;
  clinicalAction: string;
  followUp: string;
}

export interface EyeSeverityResult {
  level: DRSeverityLevel;
  name: string;
  confidence: number; // 0 - 100%
  recommendation: string;
  riskScore: number; // 0 - 10
  status?: DRSeverityStatus;
  isAvailable?: boolean;
  message?: string;
  probabilities?: Record<string, number>;
  levelProbabilities?: Record<number, number>;
  isExperimental?: boolean;
  disclaimer?: string;
  followUp?: string;
  modelName?: string;
}

export type ReferralPriority = 'Low' | 'Medium' | 'High';

export interface ExplainabilityData {
  eye: EyeSide;
  activeFinding: 'all' | 'microaneurysms' | 'hemorrhages' | 'exudates';
  heatmapOpacity: number;
  zoomLevel: number;
  attentionRegions: {
    x: number; // %
    y: number; // %
    radius: number;
    intensity: number;
    label: string;
    findingType: 'microaneurysms' | 'hemorrhages' | 'exudates';
  }[];
}

export type ScreeningStep =
  | 'login'
  | 'dashboard'
  | 'registration'
  | 'quality'
  | 'detection'
  | 'severity'
  | 'explainability'
  | 'summary'
  | 'report';

export interface ScreeningSession {
  patient: PatientInfo;
  leftEyeImage: string | null;
  rightEyeImage: string | null;
  qualityResult: QualityAssessmentResult;
  detectionResult: {
    left: EyeDetectionResult | null;
    right: EyeDetectionResult | null;
  };
  severityResult: {
    left: EyeSeverityResult | null;
    right: EyeSeverityResult | null;
  };
  referralPriority: ReferralPriority;
  overallConfidence: number;
  isComplete: boolean;
}
