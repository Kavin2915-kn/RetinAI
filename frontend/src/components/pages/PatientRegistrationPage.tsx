import React, { useState } from 'react';
import { UserPlus, ArrowRight, RotateCcw, AlertCircle, Sparkles, CheckCircle2, Calendar, Phone, Activity } from 'lucide-react';
import { useScreening } from '../../context/ScreeningContext';
import { ScreeningService } from '../../services/screeningService';
import { Gender } from '../../types';

export const PatientRegistrationPage: React.FC = () => {
  const { patient, updatePatient, clearPatient, setStep, loadSamplePatient } = useScreening();

  const [touched, setTouched] = useState<{
    name: boolean;
    age: boolean;
    gender: boolean;
  }>({
    name: false,
    age: false,
    gender: false,
  });

  const [formError, setFormError] = useState<string | null>(null);

  // Validation checks
  const isNameValid = patient.name.trim().length >= 2;
  const isAgeValid = typeof patient.age === 'number' && patient.age > 0 && patient.age <= 120;
  const isGenderValid = Boolean(patient.gender);

  const isFormValid = isNameValid && isAgeValid && isGenderValid;

  const handleNext = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ name: true, age: true, gender: true });

    if (!isFormValid) {
      setFormError('Please fill out all mandatory patient details before proceeding.');
      return;
    }

    setFormError(null);

    // Persist patient to XAMPP MySQL retina_db
    try {
      await ScreeningService.savePatient(patient);
    } catch (err) {
      console.warn('Non-blocking DB persistence log:', err);
    }

    setStep('quality');
  };

  const handleClear = () => {
    clearPatient();
    setTouched({ name: false, age: false, gender: false });
    setFormError(null);
  };

  return (
    <div id="patient-registration-page" className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 text-xs font-semibold mb-2 border border-red-200">
            <UserPlus className="w-3.5 h-3.5" />
            <span>Step 1 of Screening Pipeline</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Patient Registration
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Enter patient details to begin retinal screening.
          </p>
        </div>

        {/* Quick fill preset for evaluation */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => loadSamplePatient('high-risk')}
            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-red-50 hover:text-red-700 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border border-slate-200"
            title="Auto-fill sample patient for testing"
          >
            <Sparkles className="w-3.5 h-3.5 text-red-600" />
            <span>Fill Sample Data</span>
          </button>
        </div>
      </div>

      {/* Main Form */}
      <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6">
        {formError && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
            <span className="font-medium">{formError}</span>
          </div>
        )}

        <form onSubmit={handleNext} className="space-y-6">
          {/* Patient ID and Date auto-generated */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Generated Screening ID
              </label>
              <div className="font-mono text-xs font-bold text-slate-800 bg-white px-3 py-2 rounded-lg border border-slate-200">
                {patient.id || 'PT-AUTO'}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Screening Center / Health Facility
              </label>
              <div className="text-xs text-slate-700 bg-white px-3 py-2 rounded-lg border border-slate-200 flex items-center gap-2 truncate">
                <Activity className="w-3.5 h-3.5 text-red-600 shrink-0" />
                <span className="truncate">{patient.screeningCenter}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-6">
            {/* 1. Patient Name */}
            <div className="sm:col-span-8">
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                Patient Name <span className="text-red-500">*</span>
              </label>
              <input
                id="input-patient-name"
                type="text"
                value={patient.name}
                onChange={(e) => {
                  updatePatient({ name: e.target.value });
                  if (formError) setFormError(null);
                }}
                onBlur={() => setTouched((prev) => ({ ...prev, name: true }))}
                placeholder="e.g. Rameshwar Lal Verma"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm transition-all focus:outline-hidden ${
                  touched.name && !isNameValid
                    ? 'border-red-400 bg-red-50/30 focus:ring-2 focus:ring-red-400'
                    : 'border-slate-300 focus:ring-2 focus:ring-red-500 focus:border-transparent'
                }`}
              />
              {touched.name && !isNameValid && (
                <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1 font-medium">
                  <AlertCircle className="w-3 h-3" />
                  <span>Name is required (at least 2 characters).</span>
                </p>
              )}
            </div>

            {/* 2. Age */}
            <div className="sm:col-span-4">
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                Age (Years) <span className="text-red-500">*</span>
              </label>
              <input
                id="input-patient-age"
                type="number"
                min="1"
                max="120"
                value={patient.age === '' ? '' : patient.age}
                onChange={(e) => {
                  const val = e.target.value === '' ? '' : parseInt(e.target.value, 10);
                  updatePatient({ age: val });
                  if (formError) setFormError(null);
                }}
                onBlur={() => setTouched((prev) => ({ ...prev, age: true }))}
                placeholder="e.g. 54"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm transition-all focus:outline-hidden ${
                  touched.age && !isAgeValid
                    ? 'border-red-400 bg-red-50/30 focus:ring-2 focus:ring-red-400'
                    : 'border-slate-300 focus:ring-2 focus:ring-red-500 focus:border-transparent'
                }`}
              />
              {touched.age && !isAgeValid && (
                <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1 font-medium">
                  <AlertCircle className="w-3 h-3" />
                  <span>Enter a valid age (1 - 120).</span>
                </p>
              )}
            </div>

            {/* 3. Gender */}
            <div className="sm:col-span-12">
              <label className="block text-xs font-bold text-slate-800 mb-2">
                Gender <span className="text-red-500">*</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(['Male', 'Female', 'Other', 'Prefer not to say'] as Gender[]).map((genderOption) => {
                  const isSelected = patient.gender === genderOption;
                  return (
                    <button
                      key={genderOption}
                      type="button"
                      id={`gender-option-${genderOption.toLowerCase().replace(/\s+/g, '-')}`}
                      onClick={() => {
                        updatePatient({ gender: genderOption });
                        setTouched((prev) => ({ ...prev, gender: true }));
                        if (formError) setFormError(null);
                      }}
                      className={`px-4 py-2.5 rounded-xl text-xs font-semibold border text-center transition-all cursor-pointer ${
                        isSelected
                          ? 'border-red-600 bg-red-50 text-red-950 ring-2 ring-red-500/20'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-center gap-2">
                        {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-red-600" />}
                        <span>{genderOption}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
              {touched.gender && !isGenderValid && (
                <p className="text-[11px] text-red-600 mt-1.5 flex items-center gap-1 font-medium">
                  <AlertCircle className="w-3 h-3" />
                  <span>Please select a gender option.</span>
                </p>
              )}
            </div>

            {/* Optional Clinical Metadata (Standard for Diabetic Care) */}
            <div className="sm:col-span-6">
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Contact Phone Number (Optional)
              </label>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
                <input
                  id="input-patient-phone"
                  type="text"
                  value={patient.phone || ''}
                  onChange={(e) => updatePatient({ phone: e.target.value })}
                  placeholder="+91 98451 00000"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-red-500"
                />
              </div>
            </div>

            <div className="sm:col-span-6">
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Known Diabetes Duration (Years)
              </label>
              <input
                id="input-patient-diabetes-duration"
                type="number"
                min="0"
                max="60"
                value={patient.diabetesDurationYears === '' ? '' : patient.diabetesDurationYears}
                onChange={(e) => {
                  const val = e.target.value === '' ? '' : parseInt(e.target.value, 10);
                  updatePatient({ diabetesDurationYears: val });
                }}
                placeholder="e.g. 8"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-red-500"
              />
            </div>
          </div>

          {/* Form Actions */}
          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
            <button
              id="btn-clear-patient-form"
              type="button"
              onClick={handleClear}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 text-slate-500" />
              <span>Clear Form</span>
            </button>

            <button
              id="btn-submit-patient-form"
              type="submit"
              disabled={!isFormValid}
              className={`w-full sm:w-auto px-7 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer ${
                isFormValid
                  ? 'bg-red-600 hover:bg-red-700 text-white shadow-md shadow-red-600/20'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            >
              <span>NEXT</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
