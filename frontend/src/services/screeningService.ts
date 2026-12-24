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
    followUp: 'Immediate intervention within 24-48 hours',
  },
};

export interface ModelsRuntimeStatus {
  model_1_quality?: {
    name: string;
    filename: string;
    is_loaded: boolean;
    device?: string;
    error?: string | null;
  };
  model_2_detection?: {
    name: string;
    filename: string;
    is_loaded: boolean;
    device?: string;
    epoch?: number;
    best_mean_dice?: number;
    error?: string | null;
  };
  model_3_severity?: {
    name: string;
    filename: string;
    is_loaded: boolean;
    device?: string;
    val_qwk?: number;
    test_qwk?: number;
    test_accuracy?: number;
    error?: string | null;
  };
}

export class ScreeningService {
  private static readonly API_BASE_URL =
    import.meta.env.DEV
      ? 'http://127.0.0.1:8001/api'
      : 'https://retinai-backend-78qy.onrender.com/api';
  /**
   * Helper method to convert an image data URL, blob URL, or base64 into a File for FormData upload.
   * If the image is SVG (e.g. sample fundus), it draws it to an HTML canvas to convert to JPEG for PIL.
   */
  private static async imageToFile(imageSrc: string, eyeName: string): Promise<File> {
    if (imageSrc.startsWith('data:image/svg+xml') || imageSrc.includes('<svg')) {
      return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || 512;
          canvas.height = img.naturalHeight || 512;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0);
            canvas.toBlob((blob) => {
              if (blob) {
                resolve(new File([blob], `${eyeName}_eye.jpg`, { type: 'image/jpeg' }));
                return;
              }
              fetch(imageSrc)
                .then((r) => r.blob())
                .then((b) => resolve(new File([b], `${eyeName}_eye.jpg`, { type: 'image/jpeg' })));
            }, 'image/jpeg', 0.95);
          }
        };
        img.onerror = () => {
          fetch(imageSrc)
            .then((r) => r.blob())
            .then((b) => resolve(new File([b], `${eyeName}_eye.jpg`, { type: 'image/jpeg' })));
        };
        img.src = imageSrc;
      });
    }

    const res = await fetch(imageSrc);
    const blob = await res.blob();
    const mimeType = blob.type || 'image/jpeg';
    const ext = mimeType.includes('png') ? 'png' : 'jpg';
    return new File([blob], `${eyeName}_eye.${ext}`, { type: mimeType });
  }

  /**
   * Query status of both AI models (Model 1: Fundus Quality, Model 2: DR Detection)
   */
  static async getModelsStatus(): Promise<ModelsRuntimeStatus> {
    try {
      const response = await fetch(`${this.API_BASE_URL}/models-status`);
      if (response.ok) {
        return await response.json();
      }
    } catch (err) {
      console.warn('Failed to query models status:', err);
    }
    return {
      model_1_quality: { name: 'Quality Model (image processing.pth)', filename: 'image processing.pth', is_loaded: false },
      model_2_detection: { name: 'Detection Model (detection.pth)', filename: 'detection.pth', is_loaded: false },
    };
  }

  /**
   * Assess image quality of uploaded fundus images via FastAPI POST /api/quality-check (MODEL 1)
   */
  static async checkQuality(
    leftImage: string | null,
    rightImage: string | null,
    patientId?: string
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
        if (patientId) formData.append('patient_id', patientId);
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
          modelStatus: data.model_status || 'Active (MobileNetV3: image processing.pth)',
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
   * Run diabetic retinopathy abnormality detection via FastAPI POST /api/dr-detection (MODEL 2)
   */
  static async detectAbnormalities(
    leftImage: string | null,
    rightImage: string | null,
    patientId?: string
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
      if (patientId) formData.append('patient_id', patientId);
      formData.append('eye_side', eyeSide);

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

      // Parse detailed findings if provided by UNet Model 2
      let findings: RetinalFinding[];
      if (Array.isArray(data.detailed_findings) && data.detailed_findings.length >= 3) {
        findings = data.detailed_findings.map((f: any) => ({
          id: f.id,
          name: f.name,
          detected: Boolean(f.detected),
          confidence: typeof f.confidence === 'number' ? f.confidence : conf,
          description: f.description || '',
          countEstimated: typeof f.countEstimated === 'number' ? f.countEstimated : (f.detected ? 5 : 0),
        }));
      } else {
        findings = [
          {
            id: 'microaneurysms',
            name: 'Microaneurysms',
            detected: isMa,
            confidence: conf,
            description: isMa
              ? 'Intraretinal capillary microaneurysms detected by Model 2.'
              : 'No microaneurysms detected in retinal field.',
            countEstimated: isMa ? 5 : 0,
          },
          {
            id: 'hemorrhages',
            name: 'Hemorrhages',
            detected: isHe,
            confidence: conf,
            description: isHe
              ? 'Intraretinal blot/flame hemorrhages detected by Model 2.'
              : 'No hemorrhages detected in retinal parenchyma.',
            countEstimated: isHe ? 3 : 0,
          },
          {
            id: 'exudates',
            name: 'Exudates',
            detected: isEx,
            confidence: conf,
            description: isEx
              ? 'Hard lipid exudates detected by Model 2.'
              : 'No hard exudates or cotton wool spots detected.',
            countEstimated: isEx ? 4 : 0,
          },
        ];
      }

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
          modelName: data.model_name,
          modelStatus: data.model_status,
          severityLevel: data.severity_level,
          severityName: data.severity_name,
          attentionRegions: data.attention_regions,
          totalLesionCount: data.total_lesion_count,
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
   * Determine DR severity level (0-4) dynamically based on backend Model 2 responses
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
      // Check if backend provided a genuine, trained severity classification result.
      // Must have is_severity_available=true, severity_status='available', and an integer level 0-4.
      const isAvailable = Boolean(
        rawData &&
        rawData.is_severity_available === true &&
        rawData.severity_status === 'available' &&
        typeof rawData.severity_level === 'number' &&
        Number.isFinite(rawData.severity_level) &&
        rawData.severity_level >= 0 &&
        rawData.severity_level <= 4
      );

      if (isAvailable && typeof rawData.severity_level === 'number') {
        const level = Math.min(Math.max(Math.round(rawData.severity_level), 0), 4) as 0 | 1 | 2 | 3 | 4;
        const conf = typeof rawData.severity_confidence === 'number'
          ? rawData.severity_confidence
          : (typeof rawData.confidence === 'number' ? rawData.confidence : 90.0);
        const info = DR_SEVERITY_LEVELS[level];

        // Backend /api/dr-detection returns severity_probabilities as an integer-keyed dict
        // {0: 0.xx, 1: 0.xx, 2: 0.xx, 3: 0.xx, 4: 0.xx} — use it for levelProbabilities.
        // It also exists as named-key dict in rawData.probabilities (legacy fallback).
        const levelProbabilities: Record<number, number> | undefined =
          rawData.severity_probabilities && typeof rawData.severity_probabilities === 'object' &&
            Object.keys(rawData.severity_probabilities).some((k) => !isNaN(Number(k)))
            ? Object.fromEntries(
              Object.entries(rawData.severity_probabilities).map(([k, v]) => [Number(k), v as number])
            )
            : undefined;

        return {
          level,
          name: rawData.severity_name || info.name,
          confidence: conf,
          recommendation: rawData.recommendation || info.clinicalAction,
          riskScore: level === 0 ? 1 : level === 1 ? 3 : level === 2 ? 6 : level === 3 ? 8 : 10,
          status: 'available',
          isAvailable: true,
          message: rawData.severity_message,
          // probabilities: named keys e.g. {"Level 0 (No DR)": 0.xx, ...}
          probabilities: rawData.probabilities || undefined,
          // levelProbabilities: integer keys {0: 0.xx, 1: 0.xx, ...} parsed from severity_probabilities
          levelProbabilities,
          isExperimental: rawData.is_experimental ?? true,
          disclaimer: rawData.disclaimer || 'Experimental AI model prediction trained on IDRiD ICDR dataset. For clinical screening decision support only; requires specialist confirmation.',
          followUp: rawData.follow_up || info.followUp,
          modelName: rawData.model_name || 'MobileNetV3 (severity.pth)',
        };
      }

      // Model 2 checkpoint (detection.pth) is a 4-channel lesion segmentation network (MA, HE, EX, SE),
      // NOT a trained severity classification model. Do NOT fabricate clinical severity from lesion pixel counts.
      const rawMsg =
        rawData?.severity_message ||
        'Model 2 (detection.pth) provides 4-channel lesion segmentation (MA, HE, EX, SE). When Model 3 is offline, automated ICDR grading is disabled.';

      return {
        level: null,
        name: rawData?.severity_name || 'Grading Unavailable (Segmentation Only)',
        confidence: typeof rawData?.confidence === 'number' ? rawData.confidence : 0,
        recommendation:
          rawData?.recommendation ||
          'Automated ICDR severity grading is unavailable without a dedicated trained classifier. Please inspect lesion segmentations and consult an ophthalmologist.',
        riskScore: 0,
        status: 'unavailable',
        isAvailable: false,
        message: rawMsg,
      };
    };

    const left = computeEyeSeverity(leftDetections, rawBackendData?.left);
    const right = computeEyeSeverity(rightDetections, rawBackendData?.right);

    // Calculate referral priority based on validated severity if available, or detected lesion presence
    let referralPriority: ReferralPriority = 'Low';
    if (left.isAvailable && right.isAvailable && left.level !== null && right.level !== null) {
      const maxLevel = Math.max(left.level, right.level);
      if (maxLevel >= 3) referralPriority = 'High';
      else if (maxLevel >= 2) referralPriority = 'Medium';
      else referralPriority = 'Low';
    } else {
      const hasAnyLesions =
        leftDetections.findings.some((f) => f.detected) ||
        rightDetections.findings.some((f) => f.detected);
      referralPriority = hasAnyLesions ? 'Medium' : 'Low';
    }

    const overallConfidence = Math.round((left.confidence + right.confidence) / 2);

    return {
      left,
      right,
      referralPriority,
      overallConfidence,
    };
  }

  /**
   * Explainable AI Heatmap & Region coordinates derived from Model 2 UNet detections
   */
  static getExplainabilityData(eye: EyeSide, rawBackendData?: { left: any; right: any }): ExplainabilityData {
    const eyeRaw = rawBackendData?.[eye];

    // If Model 2 returned genuine detected attention regions, use them!
    if (eyeRaw?.attention_regions && Array.isArray(eyeRaw.attention_regions) && eyeRaw.attention_regions.length > 0) {
      return {
        eye,
        activeFinding: 'all',
        heatmapOpacity: 0.65,
        zoomLevel: 1.0,
        attentionRegions: eyeRaw.attention_regions,
      };
    }

    // Never fabricate synthetic regions if genuine detections are absent
    return {
      eye,
      activeFinding: 'all',
      heatmapOpacity: 0.65,
      zoomLevel: 1.0,
      attentionRegions: [],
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
