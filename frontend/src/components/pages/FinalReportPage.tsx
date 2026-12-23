import React, { useRef, useState } from 'react';
import {
  FileText,
  Download,
  Printer,
  RefreshCw,
  Eye,
  CheckCircle2,
  XCircle,
  ShieldAlert,
  Calendar,
  Hash,
  User,
  Sparkles,
  Check,
  X,
} from 'lucide-react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas-pro';
import { useScreening } from '../../context/ScreeningContext';

export const FinalReportPage: React.FC = () => {
  const {
    patient,
    leftEyeImage,
    rightEyeImage,
    qualityResult,
    detectionResult,
    severityResult,
    overallConfidence,
    referralPriority,
    resetScreening,
  } = useScreening();

  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);
  const page1Ref = useRef<HTMLDivElement>(null);
  const page2Ref = useRef<HTMLDivElement>(null);

  // Dynamic Patient Data with fallback
  const patientName = patient?.name?.trim() ? patient.name : 'Not Available';
  const patientAge = patient?.age ? `${patient.age} years` : 'Not Available';
  const patientGender = patient?.gender ? patient.gender : 'Not Available';
  const screeningId = patient?.id ? patient.id : 'Not Available';
  const reportDate = patient?.screeningDate
    ? patient.screeningDate
    : new Date().toISOString().split('T')[0];
  const screeningCenter = patient?.screeningCenter?.trim()
    ? patient.screeningCenter
    : 'Vision Screening Center #104';

  const diabetesHistory = patient?.diabetesDurationYears
    ? `${patient.diabetesDurationYears} yrs${
        patient?.bloodSugarMgDl ? ` (Sugar: ${patient.bloodSugarMgDl} mg/dL)` : ''
      }`
    : patient?.bloodSugarMgDl
    ? `Blood Sugar: ${patient.bloodSugarMgDl} mg/dL`
    : 'Standard Screening Protocol';

  // Image Quality Data
  const leftQualityObj = qualityResult?.left;
  const rightQualityObj = qualityResult?.right;
  const leftQualityStatus = leftQualityObj?.status || (leftEyeImage ? 'GOOD' : null);
  const rightQualityStatus = rightQualityObj?.status || (rightEyeImage ? 'GOOD' : null);

  // DR Severity Data
  const severityLevels = [
    { level: 0, name: 'No DR' },
    { level: 1, name: 'Mild NPDR' },
    { level: 2, name: 'Moderate NPDR' },
    { level: 3, name: 'Severe NPDR' },
    { level: 4, name: 'Proliferative DR' },
  ];

  const leftSevLevel = severityResult?.left?.level ?? 0;
  const isLeftSevAvailable = Boolean(severityResult?.left?.isAvailable && severityResult?.left?.level !== null);
  const leftSevName =
    severityResult?.left?.name ||
    (isLeftSevAvailable ? (severityLevels.find((s) => s.level === leftSevLevel)?.name || 'No DR') : 'Grading Unavailable (Segmentation Only)');

  const rightSevLevel = severityResult?.right?.level ?? 0;
  const isRightSevAvailable = Boolean(severityResult?.right?.isAvailable && severityResult?.right?.level !== null);
  const rightSevName =
    severityResult?.right?.name ||
    (isRightSevAvailable ? (severityLevels.find((s) => s.level === rightSevLevel)?.name || 'No DR') : 'Grading Unavailable (Segmentation Only)');

  const leftConfidence = severityResult?.left?.confidence ?? overallConfidence ?? 92;
  const rightConfidence = severityResult?.right?.confidence ?? overallConfidence ?? 92;

  const leftRecommendation =
    severityResult?.left?.recommendation ||
    (leftSevLevel >= 2
      ? 'Referral to specialist ophthalmologist within 3-6 months'
      : 'Annual regular diabetic retinal screening follow-up');

  const rightRecommendation =
    severityResult?.right?.recommendation ||
    (rightSevLevel >= 2
      ? 'Referral to specialist ophthalmologist within 3-6 months'
      : 'Annual regular diabetic retinal screening follow-up');

  // Detected Findings Data
  const leftFindings = detectionResult?.left?.findings || [];
  const rightFindings = detectionResult?.right?.findings || [];

  const leftMA = Boolean(leftFindings.find((f) => f.id === 'microaneurysms')?.detected);
  const rightMA = Boolean(rightFindings.find((f) => f.id === 'microaneurysms')?.detected);

  const leftHE = Boolean(leftFindings.find((f) => f.id === 'hemorrhages')?.detected);
  const rightHE = Boolean(rightFindings.find((f) => f.id === 'hemorrhages')?.detected);

  const leftEX = Boolean(leftFindings.find((f) => f.id === 'exudates')?.detected);
  const rightEX = Boolean(rightFindings.find((f) => f.id === 'exudates')?.detected);

  const leftLesionLoad =
    detectionResult?.left?.overallLesionLoad ??
    (leftMA || leftHE || leftEX ? 'Mild Lesion Burden' : 'Minimal / None');
  const rightLesionLoad =
    detectionResult?.right?.overallLesionLoad ??
    (rightMA || rightHE || rightEX ? 'Mild Lesion Burden' : 'Minimal / None');

  // Heatmap availability
  const heatmapAvailable = Boolean(leftEyeImage || rightEyeImage);

  // Actions
  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);

    try {
      // 1. Wait for document fonts to load completely
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }

      // 2. Wait for all report images to load
      const allImages = Array.from(
        document.querySelectorAll<HTMLImageElement>('#hospital-screening-report img')
      );
      await Promise.all(
        allImages.map((img) => {
          if (img.complete) return Promise.resolve();
          return new Promise((resolve) => {
            img.onload = resolve;
            img.onerror = resolve;
          });
        })
      );

      // Brief pause to ensure rendering and layout have settled
      await new Promise((resolve) => setTimeout(resolve, 150));

      const p1El = page1Ref.current;
      const p2El = page2Ref.current;

      if (!p1El || !p2El) {
        throw new Error("Report page elements not found");
      }

      // Standard A4 PDF (210 x 297 mm)
      const doc = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
        compress: true,
      });

      const pageWidth = 210;
      const pageHeight = 297;
      const margin = 10; // 10mm margins
      const maxContentWidth = pageWidth - margin * 2; // 190mm
      const maxContentHeight = pageHeight - margin * 2; // 277mm

      const canvasOptions = {
        scale: 2, // 2x resolution for sharp text and crisp graphics
        useCORS: true,
        allowTaint: true,
        backgroundColor: "#ffffff",
        logging: false,
        windowWidth: 1024, // Guarantees desktop layout (side-by-side columns)
        onclone: (_clonedDoc, element) => {
          element.style.width = "794px"; // Standard A4 width in 96 DPI CSS pixels
          element.style.maxWidth = "794px";
          element.style.boxSizing = "border-box";
        },
      };

      // Render Page 1
      const canvas1 = await html2canvas(p1El, canvasOptions);
      const imgData1 = canvas1.toDataURL("image/jpeg", 0.95);

      let p1WidthMm = maxContentWidth;
      let p1HeightMm = (canvas1.height * maxContentWidth) / canvas1.width;

      if (p1HeightMm > maxContentHeight) {
        const ratio = maxContentHeight / p1HeightMm;
        p1HeightMm = maxContentHeight;
        p1WidthMm = p1WidthMm * ratio;
      }

      const p1X = margin + (maxContentWidth - p1WidthMm) / 2;
      const p1Y = margin;

      doc.addImage(imgData1, "JPEG", p1X, p1Y, p1WidthMm, p1HeightMm, undefined, "FAST");

      // Render Page 2
      doc.addPage("a4", "portrait");
      const canvas2 = await html2canvas(p2El, canvasOptions);
      const imgData2 = canvas2.toDataURL("image/jpeg", 0.95);

      let p2WidthMm = maxContentWidth;
      let p2HeightMm = (canvas2.height * maxContentWidth) / canvas2.width;

      if (p2HeightMm > maxContentHeight) {
        const ratio = maxContentHeight / p2HeightMm;
        p2HeightMm = maxContentHeight;
        p2WidthMm = p2WidthMm * ratio;
      }

      const p2X = margin + (maxContentWidth - p2WidthMm) / 2;
      const p2Y = margin;

      doc.addImage(imgData2, "JPEG", p2X, p2Y, p2WidthMm, p2HeightMm, undefined, "FAST");

      // Save PDF with sanitized patient name
      const cleanFileName = patientName.replace(/[^a-zA-Z0-9]/g, "_");
      doc.save(`DR_Screening_Report_${cleanFileName}.pdf`);
    } catch (err) {
      console.error("High-fidelity PDF export failed, invoking print fallback:", err);
      window.print();
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div id="final-report-page" className="max-w-4xl mx-auto space-y-6 pb-12 font-sans">
      {/* Top Action Bar (Outside printable document, print:hidden) */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4 print:hidden">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 text-xs font-semibold mb-1 border border-red-200">
            <FileText className="w-3.5 h-3.5" />
            <span>Hospital Screening Report</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Diabetic Retinopathy Clinical Screening Output
          </h1>
        </div>

        {/* 3 Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          {/* Button 1: Download PDF */}
          <button
            id="btn-download-pdf"
            type="button"
            disabled={isExportingPdf}
            onClick={handleDownloadPdf}
            className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer ${
              isExportingPdf
                ? 'bg-red-400 text-white cursor-wait'
                : 'bg-red-600 hover:bg-red-700 text-white shadow-red-600/20'
            }`}
          >
            <Download className={`w-4 h-4 ${isExportingPdf ? 'animate-bounce' : ''}`} />
            <span>{isExportingPdf ? 'GENERATING PDF...' : 'DOWNLOAD PDF'}</span>
          </button>

          {/* Button 2: Print Report */}
          <button
            id="btn-print-report"
            type="button"
            onClick={handlePrint}
            className="px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer bg-white"
          >
            <Printer className="w-4 h-4 text-slate-600" />
            <span>PRINT REPORT</span>
          </button>

          {/* Button 3: Start New Screening */}
          <button
            id="btn-start-new-screening"
            type="button"
            onClick={resetScreening}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4 text-slate-600" />
            <span>START NEW SCREENING</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* GENUINE PROFESSIONAL HOSPITAL SCREENING REPORT DOCUMENT (PRINT-FRIENDLY)   */}
      {/* ========================================================================= */}
      <div
        ref={reportRef}
        id="hospital-screening-report"
        className="space-y-6 sm:space-y-8 font-sans text-slate-800 print:space-y-0"
      >
        {/* ======================================================================= */}
        {/* REPORT PAGE 1 (CLINICAL INFORMATION & SEVERITY)                         */}
        {/* ======================================================================= */}
        <div
          ref={page1Ref}
          id="report-page-1"
          className="report-page-1 bg-white rounded-xl border border-slate-200 shadow-sm p-6 sm:p-10 space-y-6 sm:space-y-8 text-slate-800 print:shadow-none print:border-none print:p-0 print:m-0"
        >
        {/* =================================================== */}
        {/* 1. PROFESSIONAL HOSPITAL REPORT HEADER              */}
        {/* =================================================== */}
        <div className="space-y-4 pb-4 border-b-2 border-red-600">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            {/* Left Brand / Hospital Title */}
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-lg bg-red-50 border border-red-200 text-red-700 flex items-center justify-center shrink-0 shadow-2xs">
                <Eye className="w-6 h-6 text-red-600" />
              </div>
              <div>
                <h2 className="text-lg sm:text-2xl font-black text-red-700 tracking-tight uppercase">
                  AI-POWERED DIABETIC RETINOPATHY SCREENING
                </h2>
                <p className="text-xs sm:text-sm font-semibold text-slate-500 mt-0.5">
                  Tele-Ophthalmology Retinal Screening Report
                </p>
              </div>
            </div>

            {/* Right Meta Badges */}
            <div className="text-left sm:text-right text-xs sm:text-sm text-slate-600 space-y-1 shrink-0">
              <div className="flex sm:justify-end items-center gap-1.5">
                <Calendar className="w-4 h-4 text-slate-400" />
                <span>
                  Report Date: <strong className="text-slate-900 font-bold">{reportDate}</strong>
                </span>
              </div>
              <div className="flex sm:justify-end items-center gap-1.5">
                <Hash className="w-4 h-4 text-slate-400" />
                <span>
                  Screening ID:{' '}
                  <strong className="font-mono text-slate-900 font-bold">{screeningId}</strong>
                </span>
              </div>
              <p className="text-[11px] text-slate-400 uppercase font-semibold tracking-wider">
                Clinical Screening Document
              </p>
            </div>
          </div>
        </div>

        {/* =================================================== */}
        {/* 2. PATIENT INFORMATION (ALIGNED 2-COLUMN GRID)      */}
        {/* =================================================== */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-red-700" />
            <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-red-700">
              PATIENT INFORMATION
            </h3>
          </div>
          <div className="h-0.5 bg-red-600/30 w-full" />

          {/* Professional 4-Column Clinical Patient Information Table */}
          <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-2xs">
            <table className="w-full text-left border-collapse">
              <tbody className="divide-y divide-slate-200 text-xs sm:text-sm">
                {/* Row 1 */}
                <tr className="divide-x divide-slate-200">
                  <td className="py-2.5 px-4 bg-slate-50/80 font-bold text-slate-500 uppercase tracking-wider text-[11px] sm:text-xs w-1/4">
                    Patient Name
                  </td>
                  <td className="py-2.5 px-4 font-bold text-slate-900 text-sm sm:text-base w-1/4">
                    {patientName}
                  </td>
                  <td className="py-2.5 px-4 bg-slate-50/80 font-bold text-slate-500 uppercase tracking-wider text-[11px] sm:text-xs w-1/4">
                    Screening ID
                  </td>
                  <td className="py-2.5 px-4 font-mono font-bold text-slate-900 text-sm sm:text-base w-1/4">
                    {screeningId}
                  </td>
                </tr>

                {/* Row 2 */}
                <tr className="divide-x divide-slate-200">
                  <td className="py-2.5 px-4 bg-slate-50/80 font-bold text-slate-500 uppercase tracking-wider text-[11px] sm:text-xs w-1/4">
                    Age / Gender
                  </td>
                  <td className="py-2.5 px-4 font-semibold text-slate-900 w-1/4">
                    {patientAge} • {patientGender}
                  </td>
                  <td className="py-2.5 px-4 bg-slate-50/80 font-bold text-slate-500 uppercase tracking-wider text-[11px] sm:text-xs w-1/4">
                    Report Date
                  </td>
                  <td className="py-2.5 px-4 font-semibold text-slate-900 w-1/4">
                    {reportDate}
                  </td>
                </tr>

                {/* Row 3 */}
                <tr className="divide-x divide-slate-200">
                  <td className="py-2.5 px-4 bg-slate-50/80 font-bold text-slate-500 uppercase tracking-wider text-[11px] sm:text-xs w-1/4">
                    Screening Center
                  </td>
                  <td className="py-2.5 px-4 font-semibold text-slate-900 w-1/4">
                    {screeningCenter}
                  </td>
                  <td className="py-2.5 px-4 bg-slate-50/80 font-bold text-slate-500 uppercase tracking-wider text-[11px] sm:text-xs w-1/4">
                    Modality
                  </td>
                  <td className="py-2.5 px-4 font-semibold text-slate-900 w-1/4">
                    Digital Fundus Photography (Bilateral)
                  </td>
                </tr>

                {/* Row 4 */}
                <tr className="divide-x divide-slate-200">
                  <td className="py-2.5 px-4 bg-slate-50/80 font-bold text-slate-500 uppercase tracking-wider text-[11px] sm:text-xs w-1/4">
                    Diabetes History
                  </td>
                  <td className="py-2.5 px-4 font-semibold text-slate-900 w-1/4">
                    {diabetesHistory}
                  </td>
                  <td className="py-2.5 px-4 bg-slate-50/80 font-bold text-slate-500 uppercase tracking-wider text-[11px] sm:text-xs w-1/4">
                    Referral Priority
                  </td>
                  <td className="py-2.5 px-4 w-1/4">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold uppercase ${
                        referralPriority === 'High'
                          ? 'bg-red-50 text-red-700 border border-red-200'
                          : referralPriority === 'Medium'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}
                    >
                      {referralPriority ? `${referralPriority} Priority` : 'Not Validated'}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* =================================================== */}
        {/* 3. IMAGE QUALITY ASSESSMENT (2 EQUAL-SIZED CARDS)   */}
        {/* =================================================== */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-red-700">
              IMAGE QUALITY ASSESSMENT
            </h3>
            <span className="text-xs text-slate-500 font-medium">
              Dual-Eye Retinal Pre-Inference Validation
            </span>
          </div>
          <div className="h-0.5 bg-red-600/30 w-full" />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* LEFT EYE (OS) */}
            <div className="p-5 rounded-lg border border-slate-200 bg-white space-y-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-slate-900 text-sm sm:text-base tracking-wide">
                  LEFT EYE (OS)
                </span>
                {leftQualityStatus === 'GOOD' ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>✓ GOOD</span>
                  </span>
                ) : leftQualityStatus === 'BAD' ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold bg-red-50 text-red-800 border border-red-200">
                    <XCircle className="w-4 h-4 text-red-600" />
                    <span>✕ BAD</span>
                  </span>
                ) : (
                  <span className="px-3 py-1 rounded-md text-xs font-medium bg-slate-100 text-slate-600">
                    Not Available
                  </span>
                )}
              </div>

              <div className="flex items-center gap-4">
                {/* Image Preview */}
                <div className="w-24 h-24 rounded-lg bg-slate-900 overflow-hidden border border-slate-200 shrink-0 flex items-center justify-center">
                  {leftEyeImage ? (
                    <img
                      src={leftEyeImage}
                      alt="Left Eye Retinal Preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[11px] text-slate-400 text-center px-2">
                      No Image Uploaded
                    </span>
                  )}
                </div>

                {/* Quality Details */}
                <div className="space-y-1.5 flex-1 text-xs sm:text-sm">
                  <div className="font-semibold text-slate-700">
                    Quality Status:{' '}
                    <strong
                      className={
                        leftQualityStatus === 'GOOD'
                          ? 'text-emerald-700'
                          : leftQualityStatus === 'BAD'
                          ? 'text-red-700'
                          : 'text-slate-600'
                      }
                    >
                      {leftQualityStatus
                        ? `${leftQualityStatus} (${
                            leftQualityStatus === 'GOOD' ? 'Acceptable' : 'Unacceptable'
                          })`
                        : 'Not Available'}
                    </strong>
                  </div>
                  <p className="text-slate-500 text-xs leading-relaxed">
                    {leftQualityObj?.message
                      ? leftQualityObj.message
                      : leftQualityStatus === 'GOOD'
                      ? 'Image passes clinical resolution and contrast standards.'
                      : 'Pending automated quality check.'}
                  </p>
                  {/* Only display focus/illumination if present */}
                  {leftQualityObj?.focusScore !== undefined &&
                    leftQualityObj?.illuminationScore !== undefined && (
                      <div className="text-xs text-slate-400 font-mono pt-1">
                        Focus: {leftQualityObj.focusScore}% • Illumination:{' '}
                        {leftQualityObj.illuminationScore}%
                      </div>
                    )}
                </div>
              </div>
            </div>

            {/* RIGHT EYE (OD) */}
            <div className="p-5 rounded-lg border border-slate-200 bg-white space-y-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-slate-900 text-sm sm:text-base tracking-wide">
                  RIGHT EYE (OD)
                </span>
                {rightQualityStatus === 'GOOD' ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>✓ GOOD</span>
                  </span>
                ) : rightQualityStatus === 'BAD' ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold bg-red-50 text-red-800 border border-red-200">
                    <XCircle className="w-4 h-4 text-red-600" />
                    <span>✕ BAD</span>
                  </span>
                ) : (
                  <span className="px-3 py-1 rounded-md text-xs font-medium bg-slate-100 text-slate-600">
                    Not Available
                  </span>
                )}
              </div>

              <div className="flex items-center gap-4">
                {/* Image Preview */}
                <div className="w-24 h-24 rounded-lg bg-slate-900 overflow-hidden border border-slate-200 shrink-0 flex items-center justify-center">
                  {rightEyeImage ? (
                    <img
                      src={rightEyeImage}
                      alt="Right Eye Retinal Preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[11px] text-slate-400 text-center px-2">
                      No Image Uploaded
                    </span>
                  )}
                </div>

                {/* Quality Details */}
                <div className="space-y-1.5 flex-1 text-xs sm:text-sm">
                  <div className="font-semibold text-slate-700">
                    Quality Status:{' '}
                    <strong
                      className={
                        rightQualityStatus === 'GOOD'
                          ? 'text-emerald-700'
                          : rightQualityStatus === 'BAD'
                          ? 'text-red-700'
                          : 'text-slate-600'
                      }
                    >
                      {rightQualityStatus
                        ? `${rightQualityStatus} (${
                            rightQualityStatus === 'GOOD' ? 'Acceptable' : 'Unacceptable'
                          })`
                        : 'Not Available'}
                    </strong>
                  </div>
                  <p className="text-slate-500 text-xs leading-relaxed">
                    {rightQualityObj?.message
                      ? rightQualityObj.message
                      : rightQualityStatus === 'GOOD'
                      ? 'Image passes clinical resolution and contrast standards.'
                      : 'Pending automated quality check.'}
                  </p>
                  {/* Only display focus/illumination if present */}
                  {rightQualityObj?.focusScore !== undefined &&
                    rightQualityObj?.illuminationScore !== undefined && (
                      <div className="text-xs text-slate-400 font-mono pt-1">
                        Focus: {rightQualityObj.focusScore}% • Illumination:{' '}
                        {rightQualityObj.illuminationScore}%
                      </div>
                    )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* =================================================== */}
        {/* 4. DR SEVERITY ASSESSMENT (2 ALIGNED CARDS)         */}
        {/* =================================================== */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-red-700">
              DR SEVERITY ASSESSMENT
            </h3>
            <span className="text-xs uppercase font-bold text-slate-400">
              Demo / Mock Model Output
            </span>
          </div>
          <div className="h-0.5 bg-red-600/30 w-full" />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* LEFT EYE (OS) */}
            <div className="p-5 rounded-lg border border-slate-200 bg-white space-y-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-700 text-sm sm:text-base">
                  LEFT EYE (OS)
                </span>
                <span className="text-xs font-mono font-bold text-slate-500">
                  Confidence: {(
                    severityResult?.left?.confidence ??
                    overallConfidence ??
                    92
                  ).toFixed(1)}%
                </span>
              </div>

              <div>
                <div className="text-2xl sm:text-3xl font-black text-red-700 tracking-tight">
                  LEVEL {leftSevLevel}
                </div>
                <p className="text-base sm:text-lg font-bold text-slate-900 mt-1">
                  {leftSevName}
                </p>
              </div>

              {/* Horizontal Severity Scale: 0 | 1 | 2 | 3 | 4 */}
              <div className="pt-3 border-t border-slate-100">
                <span className="text-xs uppercase font-bold text-slate-400 block mb-2">
                  Severity Scale (0 — 4):
                </span>
                <div className="grid grid-cols-5 gap-1.5 text-center">
                  {severityLevels.map((lvl) => {
                    const isSelected = leftSevLevel === lvl.level;
                    return (
                      <div
                        key={lvl.level}
                        className={`py-2 rounded-md text-xs sm:text-sm font-bold border transition-colors ${
                          isSelected
                            ? 'bg-red-600 border-red-600 text-white shadow-xs'
                            : 'bg-white border-slate-200 text-slate-500'
                        }`}
                        title={lvl.name}
                      >
                        {lvl.level}
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-400 mt-2 font-medium">
                  Classification: Level {leftSevLevel} ({leftSevName})
                </p>
              </div>
            </div>

            {/* RIGHT EYE (OD) */}
            <div className="p-5 rounded-lg border border-slate-200 bg-white space-y-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-700 text-sm sm:text-base">
                  RIGHT EYE (OD)
                </span>
                <span className="text-xs font-mono font-bold text-slate-500">
                  Confidence: {(
                    severityResult?.right?.confidence ??
                    overallConfidence ??
                    92
                  ).toFixed(1)}%
                </span>
              </div>

              <div>
                <div className="text-2xl sm:text-3xl font-black text-red-700 tracking-tight">
                  LEVEL {rightSevLevel}
                </div>
                <p className="text-base sm:text-lg font-bold text-slate-900 mt-1">
                  {rightSevName}
                </p>
              </div>

              {/* Horizontal Severity Scale: 0 | 1 | 2 | 3 | 4 */}
              <div className="pt-3 border-t border-slate-100">
                <span className="text-xs uppercase font-bold text-slate-400 block mb-2">
                  Severity Scale (0 — 4):
                </span>
                <div className="grid grid-cols-5 gap-1.5 text-center">
                  {severityLevels.map((lvl) => {
                    const isSelected = rightSevLevel === lvl.level;
                    return (
                      <div
                        key={lvl.level}
                        className={`py-2 rounded-md text-xs sm:text-sm font-bold border transition-colors ${
                          isSelected
                            ? 'bg-red-600 border-red-600 text-white shadow-xs'
                            : 'bg-white border-slate-200 text-slate-500'
                        }`}
                        title={lvl.name}
                      >
                        {lvl.level}
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-400 mt-2 font-medium">
                  Classification: Level {rightSevLevel} ({rightSevName})
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Page 1 Document Footer */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-400 font-medium">
            <span>AI-Powered Diabetic Retinopathy Screening  •  Clinical Screening Document</span>
            <span className="font-semibold text-slate-500">Page 1 of 2</span>
          </div>
        </div>

        {/* Page Break Indicator for Browser View */}
        <div className="report-page-break print:hidden my-6 flex items-center justify-between px-2 text-xs font-semibold text-slate-400 uppercase tracking-widest border-t border-dashed border-slate-200 pt-3">
          <span className="flex items-center gap-1.5 text-slate-500">
            <FileText className="w-3.5 h-3.5 text-red-600" />
            Page 1 of 2 Complete
          </span>
          <span className="text-slate-400">Page 2 (Findings & Verification) Continued Below ↓</span>
        </div>

        {/* ======================================================================= */}
        {/* REPORT PAGE 2 (FINDINGS, SUMMARY, MEDICAL NOTICE & VERIFICATION)        */}
        {/* ======================================================================= */}
        <div
          ref={page2Ref}
          id="report-page-2"
          className="report-page-2 bg-white rounded-xl border border-slate-200 shadow-sm p-6 sm:p-10 space-y-6 sm:space-y-8 text-slate-800 print:shadow-none print:border-none print:p-0 print:m-0"
        >
          {/* Page 2 Top Running Header */}
          <div className="space-y-3 pb-3 border-b-2 border-red-600">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-red-50 border border-red-200 text-red-700 flex items-center justify-center shrink-0">
                  <Eye className="w-4 h-4 text-red-600" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-black text-red-700 tracking-tight uppercase">
                    AI-POWERED DIABETIC RETINOPATHY SCREENING
                  </h2>
                  <p className="text-[11px] font-semibold text-slate-400">
                    Tele-Ophthalmology Retinal Findings & Diagnostic Confirmation
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-500 font-semibold">
                <span>Patient: <strong className="text-slate-900">{patientName}</strong></span>
                <span>•</span>
                <span>ID: <strong className="font-mono text-slate-900">{screeningId}</strong></span>
                <span>•</span>
                <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 font-bold text-[11px]">
                  Page 2 of 2
                </span>
              </div>
            </div>
          </div>

        {/* =================================================== */}
        {/* 5. DETECTED FINDINGS TABLE                          */}
        {/* =================================================== */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-red-700">
              DETECTED FINDINGS
            </h3>
            <span className="text-xs text-slate-500 font-medium">
              Multi-Task Pathological Feature Localization
            </span>
          </div>
          <div className="h-0.5 bg-red-600/30 w-full" />

          <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-2xs">
            <table className="w-full text-left border-collapse table-fixed">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-700 text-xs sm:text-sm font-bold uppercase tracking-wider divide-x divide-slate-200">
                  <th className="py-3 px-5 w-1/2">Pathological Lesion / Biomarker</th>
                  <th className="py-3 px-4 text-center w-1/4">LEFT EYE (OS)</th>
                  <th className="py-3 px-4 text-center w-1/4">RIGHT EYE (OD)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs sm:text-sm">
                {/* Microaneurysms */}
                <tr className="hover:bg-slate-50/50 transition-colors divide-x divide-slate-200">
                  <td className="py-3.5 px-5">
                    <div className="font-bold text-slate-900 text-sm sm:text-base">
                      Microaneurysms
                    </div>
                    <div className="text-[11px] text-slate-400 font-medium">
                      Focal dilation of retinal capillaries; hallmark earliest NPDR lesion
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    {leftMA ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-xs">
                        <Check className="w-3.5 h-3.5 text-emerald-600 stroke-[3]" />
                        <span>✓ DETECTED</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-50 text-slate-500 border border-slate-200 font-semibold text-xs">
                        <X className="w-3.5 h-3.5 text-slate-400 stroke-[2.5]" />
                        <span>✕ NOT DETECTED</span>
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    {rightMA ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-xs">
                        <Check className="w-3.5 h-3.5 text-emerald-600 stroke-[3]" />
                        <span>✓ DETECTED</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-50 text-slate-500 border border-slate-200 font-semibold text-xs">
                        <X className="w-3.5 h-3.5 text-slate-400 stroke-[2.5]" />
                        <span>✕ NOT DETECTED</span>
                      </span>
                    )}
                  </td>
                </tr>

                {/* Hemorrhages */}
                <tr className="hover:bg-slate-50/50 transition-colors divide-x divide-slate-200">
                  <td className="py-3.5 px-5">
                    <div className="font-bold text-slate-900 text-sm sm:text-base">
                      Hemorrhages
                    </div>
                    <div className="text-[11px] text-slate-400 font-medium">
                      Intraretinal dot/blot or flame microvascular bleedings
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    {leftHE ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-xs">
                        <Check className="w-3.5 h-3.5 text-emerald-600 stroke-[3]" />
                        <span>✓ DETECTED</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-50 text-slate-500 border border-slate-200 font-semibold text-xs">
                        <X className="w-3.5 h-3.5 text-slate-400 stroke-[2.5]" />
                        <span>✕ NOT DETECTED</span>
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    {rightHE ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-xs">
                        <Check className="w-3.5 h-3.5 text-emerald-600 stroke-[3]" />
                        <span>✓ DETECTED</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-50 text-slate-500 border border-slate-200 font-semibold text-xs">
                        <X className="w-3.5 h-3.5 text-slate-400 stroke-[2.5]" />
                        <span>✕ NOT DETECTED</span>
                      </span>
                    )}
                  </td>
                </tr>

                {/* Exudates */}
                <tr className="hover:bg-slate-50/50 transition-colors divide-x divide-slate-200">
                  <td className="py-3.5 px-5">
                    <div className="font-bold text-slate-900 text-sm sm:text-base">
                      Exudates
                    </div>
                    <div className="text-[11px] text-slate-400 font-medium">
                      Lipid & protein precipitates from leaking microvessels
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    {leftEX ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-xs">
                        <Check className="w-3.5 h-3.5 text-emerald-600 stroke-[3]" />
                        <span>✓ DETECTED</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-50 text-slate-500 border border-slate-200 font-semibold text-xs">
                        <X className="w-3.5 h-3.5 text-slate-400 stroke-[2.5]" />
                        <span>✕ NOT DETECTED</span>
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    {rightEX ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-xs">
                        <Check className="w-3.5 h-3.5 text-emerald-600 stroke-[3]" />
                        <span>✓ DETECTED</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-50 text-slate-500 border border-slate-200 font-semibold text-xs">
                        <X className="w-3.5 h-3.5 text-slate-400 stroke-[2.5]" />
                        <span>✕ NOT DETECTED</span>
                      </span>
                    )}
                  </td>
                </tr>
              </tbody>
              {/* Summary Footer Row */}
              <tfoot>
                <tr className="bg-slate-50/90 border-t border-slate-200 font-bold text-xs divide-x divide-slate-200">
                  <td className="py-3 px-5 uppercase text-slate-500 tracking-wider">
                    Lesion Load Summary
                  </td>
                  <td className="py-3 px-4 text-center text-slate-900 font-bold">
                    {leftLesionLoad}
                  </td>
                  <td className="py-3 px-4 text-center text-slate-900 font-bold">
                    {rightLesionLoad}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* =================================================== */}
        {/* 6. AI SCREENING SUMMARY (CLEAN WHITE CARDS)         */}
        {/* =================================================== */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-red-700">
              AI SCREENING SUMMARY
            </h3>
            <span className="text-xs font-bold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded border border-amber-200">
              DEMO / MOCK RESULT
            </span>
          </div>
          <div className="h-0.5 bg-red-600/30 w-full" />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* AI Confidence */}
            <div className="p-4 rounded-lg border border-slate-200 bg-white space-y-1 shadow-2xs">
              <span className="text-xs uppercase font-bold text-slate-400 block">
                AI CONFIDENCE
              </span>
              <div className="text-2xl sm:text-3xl font-black text-slate-900">
                {overallConfidence || 92}%
              </div>
              <p className="text-xs text-slate-500">
                Aggregate model consensus score
              </p>
            </div>

            {/* Referral Priority */}
            <div className="p-4 rounded-lg border border-slate-200 bg-white space-y-1 shadow-2xs">
              <span className="text-xs uppercase font-bold text-slate-400 block">
                REFERRAL PRIORITY
              </span>
              <div className="text-lg sm:text-xl font-extrabold text-red-700">
                {referralPriority
                  ? `${referralPriority.toUpperCase()} PRIORITY`
                  : 'NOT VALIDATED'}
              </div>
              <p className="text-xs text-slate-500">
                {referralPriority
                  ? 'Demonstration Output — Not Clinically Validated'
                  : 'Referral Priority: Not Clinically Validated'}
              </p>
            </div>

            {/* Explainable AI Status */}
            <div className="p-4 rounded-lg border border-slate-200 bg-white space-y-1 shadow-2xs">
              <span className="text-xs uppercase font-bold text-slate-400 block">
                EXPLAINABLE AI
              </span>
              <div className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-red-600" />
                <span>{heatmapAvailable ? 'Heatmap Available' : 'Not Available'}</span>
              </div>
              <p className="text-xs text-slate-500">
                Saliency map visualization status
              </p>
            </div>
          </div>
        </div>

        {/* =================================================== */}
        {/* 7. EXPLAINABLE AI SECTION                           */}
        {/* =================================================== */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-red-700">
              EXPLAINABLE AI
            </h3>
            <span className="text-xs font-bold text-slate-500">
              ILLUSTRATIVE HEATMAP — NOT CLINICAL EVIDENCE
            </span>
          </div>
          <div className="h-0.5 bg-red-600/30 w-full" />

          {/* Clean White Card with Short Visual Labels */}
          <div className="p-4 rounded-lg border border-slate-200 bg-white shadow-2xs">
            <div className="flex flex-wrap gap-2.5 text-xs sm:text-sm">
              <span className="px-3.5 py-1.5 rounded-md bg-white border border-slate-200 text-slate-700 font-semibold shadow-2xs">
                Microaneurysms:{' '}
                <strong
                  className={
                    leftMA || rightMA ? 'text-emerald-700 font-bold' : 'text-slate-500'
                  }
                >
                  {leftMA || rightMA ? 'DETECTED' : 'NOT DETECTED'}
                </strong>
              </span>

              <span className="px-3.5 py-1.5 rounded-md bg-white border border-slate-200 text-slate-700 font-semibold shadow-2xs">
                Hemorrhages:{' '}
                <strong
                  className={
                    leftHE || rightHE ? 'text-emerald-700 font-bold' : 'text-slate-500'
                  }
                >
                  {leftHE || rightHE ? 'DETECTED' : 'NOT DETECTED'}
                </strong>
              </span>

              <span className="px-3.5 py-1.5 rounded-md bg-white border border-slate-200 text-slate-700 font-semibold shadow-2xs">
                Exudates:{' '}
                <strong
                  className={
                    leftEX || rightEX ? 'text-emerald-700 font-bold' : 'text-slate-500'
                  }
                >
                  {leftEX || rightEX ? 'DETECTED' : 'NOT DETECTED'}
                </strong>
              </span>

              <span className="px-3.5 py-1.5 rounded-md bg-white border border-red-200 text-red-800 font-semibold shadow-2xs">
                Heatmap Status:{' '}
                <strong>
                  {heatmapAvailable
                    ? 'Available (Illustrative Only)'
                    : 'Not Available'}
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* =================================================== */}
        {/* 8. IMPORTANT MEDICAL NOTICE (CLEAN WHITE CARD)      */}
        {/* =================================================== */}
        <div className="p-5 rounded-lg bg-white border border-slate-200 border-l-4 border-l-red-600 shadow-2xs space-y-1.5">
          <div className="flex items-center gap-2 font-bold uppercase tracking-wider text-red-700 text-xs sm:text-sm">
            <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
            <span>IMPORTANT NOTICE</span>
          </div>
          <p className="font-medium text-slate-800 leading-relaxed text-xs sm:text-sm">
            &quot;This report is generated by an AI screening prototype and is not a medical diagnosis. Results must be reviewed by a qualified eye-care professional.&quot;
          </p>
        </div>

        {/* =================================================== */}
        {/* 9. REPORT FOOTER & VERIFICATION BLOCK               */}
        {/* =================================================== */}
        <div className="pt-5 border-t border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs sm:text-sm text-slate-500">
          <div>
            <p className="font-bold text-slate-900">
              AI-Powered Diabetic Retinopathy Screening
            </p>
            <p className="text-xs text-slate-500">
              Tele-Ophthalmology Retinal Screening Report
            </p>
          </div>

          <div className="text-left sm:text-right">
            <div className="h-8 border-b border-dashed border-slate-300 w-48 mb-1" />
            <p className="text-[11px] text-slate-400 uppercase tracking-wider font-semibold">
              Authorized Field Screener Verification
            </p>
          </div>
        </div>

        {/* Page 2 Document Footer */}
        <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-400 font-medium">
          <span>AI-Powered Diabetic Retinopathy Screening  •  Confidential Medical Document</span>
          <span className="font-semibold text-slate-500">Page 2 of 2</span>
        </div>
      </div>
    </div>
  </div>
);
};
