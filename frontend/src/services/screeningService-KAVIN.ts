import {
  PatientInfo,
  EyeImageQuality,
  QualityAssessmentResult,
  EyeDetectionResult,
  RetinalFinding,
  EyeSeverityResult,
  DRSeverityLevel,
  DRSeverityInfo,
  ReferralPriority,
  ExplainabilityData,
  EyeSide,
} from '../types';
import { SAMPLE_BAD_QUALITY } from '../utils/sampleImages';

// Clinical Severity Master Definitions (ICDR Classification)    
export const DR_SEVERITY_LEVELS: Record<DRSeverityLevel, DRSeverityInfo> = {
  0: {
    level: 0,
    name: 'No DR',
    shortCode: 'DR-0',
    description: 'No apparent diabetic retinopathy lesions detected in the fundus field.',
    color: '#10b981', // emerald-500
    badgeBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    clinicalAction: 'Routine annual eye screening as per standard diabetes care protocol.',
    followUp: 'Annual routine screening (12 months)',
  },
  1: {
    level: 1,
    name: 'Mild NPDR',
    shortCode: 'DR-1',
    description: 'Microaneurysms only. Small capillary dilatations without substantial vascular leakage.',
    color: '#0ea5e9', // sky-500
    badgeBg: 'bg-sky-50 text-sky-700 border-sky-200',
    clinicalAction: 'Strict glycemic and blood pressure optimization. Re-screen in 6-9 months.',
    followUp: 'Follow-up screening in 6-9 months',
  },
  2: {
    level: 2,
    name: 'Moderate NPDR',
    shortCode: 'DR-2',
    description: 'More than just microaneurysms: blot hemorrhages, hard exudates, or cotton-wool spots, but less than severe NPDR.',
    color: '#f59e0b', // amber-500
    badgeBg: 'bg-amber-50 text-amber-700 border-amber-200',
    clinicalAction: 'Refer to general ophthalmologist for comprehensive fundus examination and OCT.',
    followUp: 'Specialist ophthalmic evaluation within 3-4 months',
  },
  3: {
    level: 3,
    name: 'Severe NPDR',
    shortCode: 'DR-3',
    description: 'Any of the 4:2:1 criteria met (>20 intraretinal hemorrhages in each of 4 quadrants, definite venous beading in 2+ quadrants, or prominent IRMA in 1+ quadrant).',
    color: '#ea580c', // orange-600
    badgeBg: 'bg-orange-50 text-orange-700 border-orange-200',
    clinicalAction: 'Urgent referral to retina specialist. High risk of rapid progression to proliferative stage.',
    followUp: 'Urgent retina specialist consultation within 2-4 weeks',
  },
  4: {
    level: 4,
    name: 'Proliferative DR',
    shortCode: 'DR-4',
    description: 'Neovascularization of the disc/retina (NVD/NVE) or preretinal/vitreous hemorrhage.',
    color: '#dc2626', // red-600
    badgeBg: 'bg-red-50 text-red-700 border-red-200',
    clinicalAction: 'Immediate referral for anti-VEGF injection and/or panretinal photocoagulation (PRP).',
    followUp: 'Immediate ophthalmology referral within 24-48 hours',
  },
};

/**
 * Service architecture layer:
 * Currently simulates the backend responses for the frontend prototype.
 * Prepared to connect to FastAPI endpoints:
 * - POST /api/quality-check
 * - POST /api/dr-detection
 * - POST /api/severity
 * - POST /api/explainability
 */
export class ScreeningService {

  private static readonly API_BASE_URL =
    import.meta.env.DEV
      ? 'http://127.0.0.1:8001/api'
      : 'https://retinai-backend-78qy.onrender.com/api';


  /**
   * Helper method to convert an image data URL, blob URL, or base64 into a File for FormData upload
   */
  private static async imageToFile(imageSrc: string, eyeName: string): Promise<File> {
    const res = await fetch(imageSrc);
    const blob = await res.blob();
    const mimeType = blob.type || 'image/jpeg';
    const ext = mimeType.includes('png') ? 'png' : 'jpg';
    return new File([blob], `${eyeName}_eye.${ext}`, { type: mimeType });
  }

  /**
   * Assess image quality of uploaded fundus images via FastAPI POST /api/quality-check
   */
  static async checkQuality(
    leftImage: string | null,
    rightImage: string | null
  ): Promise<QualityAssessmentResult> {
    const assessEye = async (imageSrc: string | null, eyeSide: EyeSide): Promise<EyeImageQuality> => {
      if (!imageSrc) {
        return {
          focusScore: 0,
          illuminationScore: 0,
          fieldVisibilityScore: 0,
          status: 'BAD',
          message: `No image uploaded for ${eyeSide} eye.`,
        };
      }

      try {
        const file = await this.imageToFile(imageSrc, eyeSide);
        const formData = new FormData();
        formData.append('file', file);
        formData.append('patient_id', patientId);
        formData.append('eye_side', eyeSide);

        const response = await fetch(`${this.API_BASE_URL}/quality-check`, {
          method: 'POST',
          body: formData,
        });

        if (!response.ok) {
          throw new Error(`Quality check failed with HTTP ${response.status}`);
        }

        const data = await response.json();
        const isGood = data.quality === 'Good';
        const confidence = typeof data.confidence === 'number' ? data.confidence : (isGood ? 94 : 35);
        const classification = data.class_name || (isGood ? 'FUNDUS' : 'NON_FUNDUS');

        // Dynamic clinical metric estimation driven by model confidence
        const focusScore = isGood ? Math.min(99, Math.max(80, Math.round(confidence * 0.96))) : Math.min(50, Math.round(confidence * 0.5));
        const illuminationScore = isGood ? Math.min(98, Math.max(82, Math.round(confidence * 0.98))) : Math.min(48, Math.round(confidence * 0.45));
        const fieldVisibilityScore = isGood ? Math.min(97, Math.max(78, Math.round(confidence * 0.94))) : Math.min(45, Math.round(confidence * 0.42));

        return {
          focusScore,
          illuminationScore,
          fieldVisibilityScore,
          status: isGood ? 'GOOD' : 'BAD',
          classification,
          confidence,
          modelStatus: data.model_status || 'MobileNetV3 AI Engine',
          message: data.message || (isGood ? 'Valid fundus image verified.' : 'Image quality check failed.'),
        };
      } catch (err: any) {
        console.error(`Quality check API error for ${eyeSide} eye:`, err);
        return {
          focusScore: 0,
          illuminationScore: 0,
          fieldVisibilityScore: 0,
          status: 'BAD',
          classification: 'ERROR',
          confidence: 0,
          message: `Backend API error (${err.message || 'Connection refused'}). Ensure FastAPI server is running on http://127.0.0.1:8001.`,
        };
      }
    };

    const [left, right] = await Promise.all([
      assessEye(leftImage, 'left'),
      assessEye(rightImage, 'right'),
    ]);

    const passed = left.status === 'GOOD' && right.status === 'GOOD';

    return {
      left,
      right,
      checkedAt: new Date().toISOString(),
      passed,
    };
  }

  /**
   * Run diabetic retinopathy abnormality detection via FastAPI POST /api/dr-detection
   */
  static async detectAbnormalities(
    leftImage: string | null,
    rightImage: string | null
  ): Promise<{ left: EyeDetectionResult; right: EyeDetectionResult; rawBackend?: { left: any; right: any } }> {
    const detectEye = async (imageSrc: string | null, eyeSide: EyeSide) => {
      if (!imageSrc) {
        return {
          result: {
            analyzedAt: new Date().toISOString(),
            overallLesionLoad: 'None' as const,
            findings: [],
          },
          raw: null,
        };
      }

      const file = await this.imageToFile(imageSrc, eyeSide);
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch(`${this.API_BASE_URL}/dr-detection`, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`DR Detection failed with HTTP ${response.status}`);
      }

      const data = await response.json();
      const rawFindings = data.findings || {};
      const conf = typeof data.confidence === 'number' ? data.confidence : 97.0;

      const isMa = rawFindings.microaneurysms === 'Detected';
      const isHe = rawFindings.hemorrhages === 'Detected';
      const isEx = rawFindings.exudates === 'Detected';

      const findings: RetinalFinding[] = [
        {
          id: 'microaneurysms',
          name: 'Microaneurysms',
          detected: isMa,
          confidence: conf,
          description: isMa
            ? 'Intraretinal capillary microaneurysms detected.'
            : 'No microaneurysms detected in retinal field.',
          countEstimated: isMa ? 5 : 0,
        },
        {
          id: 'hemorrhages',
          name: 'Hemorrhages',
          detected: isHe,
          confidence: conf,
          description: isHe
            ? 'Intraretinal blot/flame hemorrhages detected.'
            : 'No hemorrhages detected in retinal parenchyma.',
          countEstimated: isHe ? 3 : 0,
        },
        {
          id: 'exudates',
          name: 'Exudates',
          detected: isEx,
          confidence: conf,
          description: isEx
            ? 'Hard lipid exudates detected.'
            : 'No hard exudates or cotton wool spots detected.',
          countEstimated: isEx ? 4 : 0,
        },
      ];

      const detectedCount = findings.filter((f) => f.detected).length;
      let overallLesionLoad: 'None' | 'Mild' | 'Moderate' | 'High' = 'None';
      if (detectedCount === 1) overallLesionLoad = 'Mild';
      else if (detectedCount === 2) overallLesionLoad = 'Moderate';
      else if (detectedCount >= 3) overallLesionLoad = 'High';

      return {
        result: {
          analyzedAt: new Date().toISOString(),
          overallLesionLoad,
          findings,
        },
        raw: data,
      };
    };

    const [leftRes, rightRes] = await Promise.all([
      detectEye(leftImage, 'left'),
      detectEye(rightImage, 'right'),
    ]);

    return {
      left: leftRes.result,
      right: rightRes.result,
      rawBackend: {
        left: leftRes.raw,
        right: rightRes.raw,
      },
    };
  }

  /**
   * Determine DR severity level (0-4) dynamically based on backend responses
   */
  static async assessSeverity(
    leftDetections: EyeDetectionResult,
    rightDetections: EyeDetectionResult,
    rawBackendData?: { left: any; right: any }
  ): Promise<{
    left: EyeSeverityResult;
    right: EyeSeverityResult;
    referralPriority: ReferralPriority;
    overallConfidence: number;
  }> {
    const computeEyeSeverity = (result: EyeDetectionResult, rawData?: any): EyeSeverityResult => {
      let level: DRSeverityLevel = 0;
      let conf = 97.0;

      if (rawData && typeof rawData.severity_level === 'number') {
        level = Math.min(Math.max(rawData.severity_level, 0), 4) as DRSeverityLevel;
        conf = typeof rawData.confidence === 'number' ? rawData.confidence : 97.0;
      } else {
        const ma = result.findings.find((f) => f.id === 'microaneurysms')?.detected;
        const he = result.findings.find((f) => f.id === 'hemorrhages')?.detected;
        const ex = result.findings.find((f) => f.id === 'exudates')?.detected;

        if (ma && he && ex) level = 2;
        else if (ma && (he || ex)) level = 2;
        else if (ma || he || ex) level = 1;
        else level = 0;
      }

      const info = DR_SEVERITY_LEVELS[level];

      return {
        level,
        name: rawData?.severity_name || info.name,
        confidence: conf,
        recommendation: info.clinicalAction,
        riskScore: level === 0 ? 1 : level === 1 ? 3 : level === 2 ? 6 : level === 3 ? 8 : 10,
      };
    };

    const left = computeEyeSeverity(leftDetections, rawBackendData?.left);
    const right = computeEyeSeverity(rightDetections, rawBackendData?.right);

    const maxLevel = Math.max(left.level, right.level);
    let referralPriority: ReferralPriority = 'Low';
    if (maxLevel >= 3) referralPriority = 'High';
    else if (maxLevel >= 2) referralPriority = 'Medium';
    else referralPriority = 'Low';

    const overallConfidence = Math.round((left.confidence + right.confidence) / 2);

    return {
      left,
      right,
      referralPriority,
      overallConfidence,
    };
  }

  /**
   * Explainable AI Heatmap & Region coordinates simulation
   */
  static getExplainabilityData(eye: EyeSide): ExplainabilityData {
    return {
      eye,
      activeFinding: 'all',
      heatmapOpacity: 0.65,
      zoomLevel: 1.0,
      attentionRegions: [
        {
          x: 56, // % from left
          y: 42, // % from top
          radius: 28,
          intensity: 0.92,
          label: 'Temporal Capillary Dilation & MA Clusters',
          findingType: 'microaneurysms',
        },
        {
          x: 64,
          y: 49,
          radius: 34,
          intensity: 0.88,
          label: 'Perimacular Blot Hemorrhages Area',
          findingType: 'hemorrhages',
        },
        {
          x: 68,
          y: 44,
          radius: 30,
          intensity: 0.84,
          label: 'Circinate Hard Exudate Deposition',
          findingType: 'exudates',
        },
        {
          x: 52,
          y: 62,
          radius: 24,
          intensity: 0.76,
          label: 'Inferior Arcade Minor Microaneurysm Region',
          findingType: 'microaneurysms',
        },
      ],
    };
  }

  /**
   * Check connection status to MySQL database retina_db
   */
  static async getDatabaseStatus(): Promise<{ connected: boolean; database?: string; host?: string; tables?: string[]; error?: string }> {
    try {
      const response = await fetch(`${this.API_BASE_URL}/db-status`);
      if (response.ok) {
        return await response.json();
      }
    } catch (err: any) {
      console.warn('Failed to fetch DB status:', err);
    }
    return { connected: false, error: 'Database service unreachable' };
  }

  /**
   * Persist registered patient details to retina_db
   */
  static async savePatient(patient: PatientInfo): Promise<boolean> {
    try {
      const response = await fetch(`${this.API_BASE_URL}/patients`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: patient.id,
          name: patient.name,
          age: typeof patient.age === 'number' ? patient.age : null,
          gender: patient.gender || null,
          phone: patient.phone || null,
          diabetes_duration_years: typeof patient.diabetesDurationYears === 'number' ? patient.diabetesDurationYears : null,
          blood_sugar_mg_dl: typeof patient.bloodSugarMgDl === 'number' ? patient.bloodSugarMgDl : null,
          screening_date: patient.screeningDate || null,
          screening_center: patient.screeningCenter || null,
        }),
      });
      return response.ok;
    } catch (err) {
      console.warn('Could not save patient to database:', err);
      return false;
    }
  }
}
