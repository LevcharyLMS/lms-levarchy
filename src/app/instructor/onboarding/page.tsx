"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { Logo } from "@/components/ui/logo";
import {
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  GraduationCap,
  BookOpen,
  MapPin,
  ShieldCheck,
  Upload,
  User,
} from "lucide-react";

const SUBJECTS = [
  "Mathematics",
  "Calculus & Advanced Math",
  "Physics",
  "Chemistry",
  "Biology",
  "Computer Science",
  "English Literature",
  "History",
  "SAT / ACT Prep",
  "AP Courses",
  "Economics",
  "World Languages",
];

const TUTOR_GRADE_LEVELS = ["Elementary School", "Middle School", "High School"];
const FACULTY_GRADE_LEVELS = [
  "High School / AP",
  "College / University",
  "Adult Professionals",
];
const ALL_GRADE_LEVELS = [
  "Elementary School",
  "Middle School",
  "High School",
  "High School / AP",
  "College / University",
  "Adult Professionals",
];

const STEPS = [
  { id: 1, label: "Role & Profile", icon: User },
  { id: 2, label: "Subjects & Levels", icon: BookOpen },
  { id: 3, label: "Location & Contact", icon: MapPin },
  { id: 4, label: "Verification Docs", icon: Upload },
  { id: 5, label: "Review & Submit", icon: ShieldCheck },
];

export default function InstructorOnboardingPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1: Role & Profile
  const [instructorType, setInstructorType] = useState<"TUTOR" | "FACULTY" | "BOTH">("TUTOR");
  const [headline, setHeadline] = useState("");
  const [bio, setBio] = useState("");
  const [qualifications, setQualifications] = useState("");
  const [institutionName, setInstitutionName] = useState("");
  const [experienceYears, setExperienceYears] = useState("2");

  // Step 2: Subjects, Levels & Format
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [gradeLevels, setGradeLevels] = useState<string[]>([]);
  const [preferredFormat, setPreferredFormat] = useState<"VIRTUAL" | "PHYSICAL" | "BOTH">("VIRTUAL");
  const [hourlyRate, setHourlyRate] = useState("45");
  const [hoursPerWeek, setHoursPerWeek] = useState("10");

  // Step 3: Flexible Location & Contact
  const [phone, setPhone] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [city, setCity] = useState("");
  const [stateVal, setStateVal] = useState("");
  const [country, setCountry] = useState("");
  const [postalCode, setPostalCode] = useState("");

  // Step 4: Role-Specific Verification
  const [idDocFile, setIdDocFile] = useState<{ fileName: string; mimeType: string; fileSize: number } | null>(null);
  const [addressDocFile, setAddressDocFile] = useState<{ fileName: string; mimeType: string; fileSize: number } | null>(null);
  const [institutionalDocFile, setInstitutionalDocFile] = useState<{ fileName: string; mimeType: string; fileSize: number } | null>(null);
  const [legalFullName, setLegalFullName] = useState("");
  const [electronicSignature, setElectronicSignature] = useState("");
  const [addressFitCertified, setAddressFitCertified] = useState(false);

  const availableLevels =
    instructorType === "TUTOR"
      ? TUTOR_GRADE_LEVELS
      : instructorType === "FACULTY"
      ? FACULTY_GRADE_LEVELS
      : ALL_GRADE_LEVELS;

  const handleRoleChange = (nextRole: "TUTOR" | "FACULTY" | "BOTH") => {
    setInstructorType(nextRole);
    const allowed =
      nextRole === "TUTOR"
        ? TUTOR_GRADE_LEVELS
        : nextRole === "FACULTY"
        ? FACULTY_GRADE_LEVELS
        : ALL_GRADE_LEVELS;
    setGradeLevels((prev) => prev.filter((g) => allowed.includes(g)));
  };

  const toggleItem = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const handleNext = () => {
    setError(null);
    if (step === 1) {
      if (!headline.trim() || !bio.trim()) {
        setError("Please enter your headline and bio.");
        return;
      }
      if ((instructorType === "FACULTY" || instructorType === "BOTH") && !institutionName.trim()) {
        setError("Faculty and Both roles require your school, college, or university name.");
        return;
      }
    }
    if (step === 2) {
      if (selectedSubjects.length === 0 || gradeLevels.length === 0) {
        setError("Please select at least one subject and one allowed grade/audience level.");
        return;
      }
    }
    if (step === 3) {
      if (!addressLine1.trim() || !city.trim() || !stateVal.trim() || !country.trim()) {
        setError("Street address, city, state, and country are required.");
        return;
      }
    }
    if (step === 4) {
      if (!idDocFile || !addressDocFile) {
        setError("Please upload both Government ID and Proof of Address documents.");
        return;
      }
      if ((instructorType === "FACULTY" || instructorType === "BOTH") && !institutionalDocFile) {
        setError("Faculty and Both roles must upload an institutional teaching proof document.");
        return;
      }
      if (!legalFullName.trim() || !electronicSignature.trim() || !addressFitCertified) {
        setError("Please complete the background check authorization and address certification.");
        return;
      }
    }
    setStep((s) => Math.min(5, s + 1));
  };

  const handleSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/instructor/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user?.id,
          instructorType,
          headline,
          bio,
          qualifications,
          experienceYears,
          institutionName,
          subjects: selectedSubjects,
          gradeLevels,
          preferredFormat,
          hourlyRate,
          hoursPerWeek,
          phone,
          residentialAddress: {
            addressLine1,
            addressLine2,
            city,
            state: stateVal,
            country,
            postalCode,
          },
          idDocument: idDocFile,
          proofOfAddressDocument: addressDocFile,
          institutionalProofDocument: institutionalDocFile || undefined,
          backgroundCheckAuthorization: {
            legalFullName,
            electronicSignature,
            addressFitCertified,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to submit onboarding.");
        return;
      }
      window.location.href = "/instructor/dashboard";
    } catch (err: any) {
      setError(err.message || "Network error during submission.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Logo />
          <span className="text-xs font-semibold px-3 py-1 rounded-full bg-teal-100 text-teal-800">
            Instructor Onboarding • Step {step} of 5
          </span>
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-5 gap-2">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = step === s.id;
            const done = step > s.id;
            return (
              <div
                key={s.id}
                className={`p-2.5 rounded-xl border text-center text-[11px] font-semibold flex flex-col items-center gap-1 ${
                  active
                    ? "bg-teal-600 text-white border-teal-600"
                    : done
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-white text-slate-400 border-slate-200"
                }`}
              >
                {done ? <CheckCircle2 className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                <span className="truncate w-full">{s.label}</span>
              </div>
            );
          })}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {error}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">1. Choose Your Instructor Role</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    id: "TUTOR" as const,
                    title: "Tutor",
                    desc: "Non-institutional educator. Restricted to K-12 school tuition grades.",
                  },
                  {
                    id: "FACULTY" as const,
                    title: "Faculty",
                    desc: "School/College/University experience. Teaches higher grades & professionals.",
                  },
                  {
                    id: "BOTH" as const,
                    title: "Both",
                    desc: "Full institutional verification. Can teach all grades & 1-on-1 tuition.",
                  },
                ].map((role) => (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => handleRoleChange(role.id)}
                    className={`p-3.5 rounded-xl border text-left transition-all ${
                      instructorType === role.id
                        ? "border-teal-600 bg-teal-50/70 ring-2 ring-teal-500/20"
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <GraduationCap className="w-4 h-4 text-teal-600" />
                      {role.title}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1">{role.desc}</p>
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Headline *</label>
                <input
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="e.g., High School Math & SAT Tutor"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bio *</label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Describe your teaching style and experience..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              {(instructorType === "FACULTY" || instructorType === "BOTH") && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-purple-50/70 border border-purple-200">
                  <div>
                    <label className="block text-xs font-semibold text-purple-900 mb-1">
                      School / College / University Name *
                    </label>
                    <input
                      value={institutionName}
                      onChange={(e) => setInstitutionName(e.target.value)}
                      placeholder="e.g., Stanford University"
                      className="w-full px-3 py-2 text-xs border border-purple-200 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-purple-900 mb-1">
                      Years of Experience
                    </label>
                    <input
                      type="number"
                      value={experienceYears}
                      onChange={(e) => setExperienceYears(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-purple-200 rounded-lg bg-white"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Qualifications / Certifications
                </label>
                <input
                  value={qualifications}
                  onChange={(e) => setQualifications(e.target.value)}
                  placeholder="e.g., B.Sc. Mathematics, Certified Tutor"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">2. Subjects, Levels & Rates</h2>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">Subjects *</label>
                <div className="flex flex-wrap gap-2">
                  {SUBJECTS.map((subj) => (
                    <button
                      key={subj}
                      type="button"
                      onClick={() => toggleItem(selectedSubjects, setSelectedSubjects, subj)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border ${
                        selectedSubjects.includes(subj)
                          ? "bg-teal-600 text-white border-teal-600"
                          : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      {subj}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Allowed Grade / Audience Levels ({instructorType}) *
                </label>
                <div className="flex flex-wrap gap-2 mt-1.5">
                  {availableLevels.map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => toggleItem(gradeLevels, setGradeLevels, lvl)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border ${
                        gradeLevels.includes(lvl)
                          ? "bg-indigo-600 text-white border-indigo-600"
                          : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Format</label>
                  <select
                    value={preferredFormat}
                    onChange={(e) => setPreferredFormat(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  >
                    <option value="VIRTUAL">Virtual</option>
                    <option value="PHYSICAL">In-Person</option>
                    <option value="BOTH">Hybrid (Both)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Hourly Rate ($)</label>
                  <input
                    type="number"
                    value={hourlyRate}
                    onChange={(e) => setHourlyRate(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Hours / Week</label>
                  <input
                    type="number"
                    value={hoursPerWeek}
                    onChange={(e) => setHoursPerWeek(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">3. Residential Location & Contact</h2>
              <p className="text-xs text-slate-500">
                Your State and Country will be displayed on your public profile only after Admin verifies your address proof. You can update them anytime if you move.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Phone Number"
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
                <input
                  value={addressLine1}
                  onChange={(e) => setAddressLine1(e.target.value)}
                  placeholder="Street Address Line 1 *"
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
                <input
                  value={addressLine2}
                  onChange={(e) => setAddressLine2(e.target.value)}
                  placeholder="Apt / Suite (Optional)"
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City *"
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
                <input
                  value={stateVal}
                  onChange={(e) => setStateVal(e.target.value)}
                  placeholder="State / Province *"
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
                <input
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="Country *"
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
                <input
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="Postal / ZIP Code"
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">
                4. Verification Documents ({instructorType})
              </h2>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Government ID Document (PDF, JPG, PNG) *
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) setIdDocFile({ fileName: f.name, mimeType: f.type, fileSize: f.size });
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg file:mr-3 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-teal-50 file:text-teal-700"
                  />
                  {idDocFile && (
                    <p className="text-[11px] text-emerald-700 mt-1">
                      Selected: {idDocFile.fileName} ({Math.round(idDocFile.fileSize / 1024)} KB)
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Proof of Address Document (Utility Bill / Bank Statement) *
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) setAddressDocFile({ fileName: f.name, mimeType: f.type, fileSize: f.size });
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg file:mr-3 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-teal-50 file:text-teal-700"
                  />
                  {addressDocFile && (
                    <p className="text-[11px] text-emerald-700 mt-1">
                      Selected: {addressDocFile.fileName} ({Math.round(addressDocFile.fileSize / 1024)} KB)
                    </p>
                  )}
                </div>
                {(instructorType === "FACULTY" || instructorType === "BOTH") && (
                  <div>
                    <label className="block text-xs font-semibold text-purple-900 mb-1">
                      Institutional Teaching Proof (Employment Letter / Faculty ID) *
                    </label>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) setInstitutionalDocFile({ fileName: f.name, mimeType: f.type, fileSize: f.size });
                      }}
                      className="w-full px-3 py-2 text-xs border border-purple-200 rounded-lg bg-purple-50/40 file:mr-3 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-purple-100 file:text-purple-800"
                    />
                    {institutionalDocFile && (
                      <p className="text-[11px] text-emerald-700 mt-1">
                        Selected: {institutionalDocFile.fileName} ({Math.round(institutionalDocFile.fileSize / 1024)} KB)
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <p className="text-xs font-bold text-slate-800">Background Check Authorization</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    value={legalFullName}
                    onChange={(e) => setLegalFullName(e.target.value)}
                    placeholder="Legal Full Name *"
                    className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  />
                  <input
                    value={electronicSignature}
                    onChange={(e) => setElectronicSignature(e.target.value)}
                    placeholder="Electronic Signature (/s/ Your Name) *"
                    className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={addressFitCertified}
                    onChange={(e) => setAddressFitCertified(e.target.checked)}
                  />
                  <span>
                    I certify that my residential address matches my uploaded proof of address and authorize verification.
                  </span>
                </label>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-3 text-xs text-slate-700">
              <h2 className="text-lg font-bold text-slate-900">5. Review & Submit for Verification</h2>
              <p>
                <strong>Role:</strong> {instructorType}
              </p>
              <p>
                <strong>Headline:</strong> {headline}
              </p>
              <p>
                <strong>Subjects:</strong> {selectedSubjects.join(", ")}
              </p>
              <p>
                <strong>Allowed Levels:</strong> {gradeLevels.join(", ")}
              </p>
              <p>
                <strong>Location:</strong> {city}, {stateVal}, {country}
              </p>
              <p>
                <strong>Documents:</strong> {idDocFile?.fileName}, {addressDocFile?.fileName}
                {institutionalDocFile ? `, ${institutionalDocFile.fileName}` : ""}
              </p>
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                Your profile will display as <strong>Unverified</strong> until an Admin reviews and approves your documents.
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              disabled={step === 1}
              className="px-4 py-2 text-xs font-semibold text-slate-600 disabled:opacity-40 flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>

            {step < 5 ? (
              <button
                type="button"
                onClick={handleNext}
                className="px-4 py-2 text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white rounded-lg flex items-center gap-1"
              >
                Continue <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting}
                className="px-5 py-2 text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white rounded-lg"
              >
                {submitting ? "Submitting..." : "Submit Onboarding & Verification"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
