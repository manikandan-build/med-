import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  PhoneCall,
  Lock,
  Unlock,
  CheckCircle2,
  ShieldCheck,
  FileText,
  Clock,
  AlertCircle,
  QrCode,
} from 'lucide-react';
import { getAllPatients, getPatientById } from '../data/storage';
import {
  AUTHORIZED_ADMINS,
  checkRateLimit,
  inspectPayload,
  logSecurityEvent,
  recordFailedAttempt,
  resetRateLimit,
} from '../security/firewall';
import QRCodeCard from './QRCodeCard';

function formatTimestamp(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

export default function PatientProfileView({ patientId, onNavigate }) {
  const [patient, setPatient] = useState(null);
  const [allPatients, setAllPatients] = useState([]);
  const [activeTab, setActiveTab] = useState('general'); // 'general' | 'secured'

  const [showUnlockPrompt, setShowUnlockPrompt] = useState(false);
  const [unlockPhone, setUnlockPhone] = useState('');
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlockError, setUnlockError] = useState('');
  const [unlockedBy, setUnlockedBy] = useState('');
  const [lockSeconds, setLockSeconds] = useState(0);

  const rateKey = `unlock:${String(patientId || '').toUpperCase()}`;

  useEffect(() => {
    setAllPatients(getAllPatients());
    const found = getPatientById(patientId);
    setPatient(found);
    setActiveTab('general');
    setShowUnlockPrompt(false);
    setUnlockPhone('');
    setUnlockPassword('');
    setUnlockError('');
    setUnlockedBy('');

    const rl = checkRateLimit(`unlock:${String(patientId || '').toUpperCase()}`);
    setLockSeconds(rl.locked ? rl.remainingSeconds : 0);
  }, [patientId]);

  useEffect(() => {
    if (lockSeconds <= 0) return undefined;
    const timer = setInterval(() => {
      const rl = checkRateLimit(rateKey);
      if (rl.locked) {
        setLockSeconds(rl.remainingSeconds);
      } else {
        setLockSeconds(0);
        setUnlockError('');
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [lockSeconds, rateKey]);

  const handleUnlockSubmit = (e) => {
    e.preventDefault();
    setUnlockError('');

    const cleanPhone = unlockPhone.replace(/\s+/g, '').trim();
    const waf = inspectPayload(
      { phone: cleanPhone, password: unlockPassword },
      { source: `Secured History Unlock (${patient.id})`, identifier: cleanPhone || patient.id }
    );
    if (!waf.allowed) {
      setUnlockError(`Blocked by Firewall: ${waf.reason}`);
      return;
    }

    const rl = checkRateLimit(rateKey);
    if (rl.locked) {
      setLockSeconds(rl.remainingSeconds);
      setUnlockError(rl.message);
      return;
    }

    const isPatientMatch =
      cleanPhone === patient.phone && unlockPassword === patient.password;
    const adminMatch = AUTHORIZED_ADMINS.find(
      (a) => a.phone === cleanPhone && a.password === unlockPassword
    );

    if (!isPatientMatch && !adminMatch) {
      const failStatus = recordFailedAttempt(
        rateKey,
        `Secured History Unlock (${patient.id})`
      );
      if (failStatus.locked) {
        setLockSeconds(failStatus.remainingSeconds);
        setUnlockError(failStatus.message);
      } else {
        setUnlockError(
          `Access denied. Credentials do not match this patient or an authorized admin. (${failStatus.remainingAttempts} attempt(s) left)`
        );
      }
      return;
    }

    resetRateLimit(rateKey);
    const verifier = adminMatch
      ? `Admin Verified (${adminMatch.label})`
      : 'Patient Credentials Verified';

    logSecurityEvent({
      status: 'ALLOWED',
      source: `Secured History Unlock (${patient.id})`,
      attackType: 'None',
      severity: 'INFO',
      identifier: cleanPhone,
      details: `Unlocked Secured History via ${verifier}`,
    });

    setUnlockedBy(verifier);
    setShowUnlockPrompt(false);
    setUnlockPassword('');
  };

  if (!patient) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="rounded border border-[#FECACA] bg-white p-6">
          <div className="flex items-center gap-2 text-base font-bold text-[#DC2626]">
            <AlertCircle className="h-5 w-5" />
            <span>Patient Profile Not Found</span>
          </div>
          <p className="mt-2 text-sm text-[#475569]">
            No emergency profile exists for Patient ID &ldquo;{patientId}&rdquo; in local browser storage.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="mt-4 rounded border border-[#0F172A] bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white"
          >
            Return to Entry Screen
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      {/* Quick QR Test Switcher Strip */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded border border-[#E2E8F0] bg-white px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#475569]">
          <QrCode className="h-4 w-4 text-[#0F172A]" />
          <span>Quick QR Test Switcher:</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {allPatients.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onNavigate(`/patient/${p.id}`)}
              className={`rounded border px-2.5 py-1 text-xs font-semibold tabular-nums ${
                p.id === patient.id
                  ? 'border-[#0F172A] bg-[#0F172A] text-white'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-[#E2E8F0]'
              }`}
            >
              {p.id} · {p.fullName.split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      {/* TOP SECTION: Welcome Header + Core Emergency Summary + QR */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <div className="rounded border border-[#E2E8F0] bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#059669]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Active Emergency Profile
                  </span>
                  <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-xs font-bold text-[#0F172A] tabular-nums">
                    ID: {patient.id}
                  </span>
                </div>
                <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#0F172A]">
                  Welcome, {patient.fullName}
                </h1>
              </div>

              <div className="text-right">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                  Blood Group
                </div>
                <div className="mt-0.5 inline-block rounded border-2 border-[#DC2626] bg-[#FEF2F2] px-3 py-1 text-lg font-bold text-[#DC2626] tabular-nums">
                  {patient.bloodGroup}
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded border border-[#FECACA] bg-[#FEF2F2] p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#DC2626]">
                  <AlertTriangle className="h-4 w-4" />
                  Critical Allergies
                </div>
                <div className="mt-1.5 text-sm font-semibold text-[#0F172A]">
                  {patient.allergies}
                </div>
              </div>

              <div className="rounded border border-[#FECACA] bg-[#FEF2F2] p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#DC2626]">
                  <AlertTriangle className="h-4 w-4" />
                  Medical Emergencies
                </div>
                <div className="mt-1.5 text-sm font-semibold text-[#0F172A]">
                  {patient.medicalEmergencies}
                </div>
              </div>

              <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 sm:col-span-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#334155]">
                  <PhoneCall className="h-4 w-4 text-[#059669]" />
                  Emergency Contact
                </div>
                <div className="mt-1 text-sm font-semibold text-[#0F172A] tabular-nums">
                  {patient.emergencyContact}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4">
          <QRCodeCard patientId={patient.id} patientName={patient.fullName} />
        </div>
      </div>

      {/* BOTTOM SECTION: General History vs Secured History */}
      <div className="mt-6 rounded border border-[#E2E8F0] bg-white">
        <div className="flex flex-wrap border-b border-[#E2E8F0] bg-[#F8FAFC]">
          <button
            type="button"
            onClick={() => setActiveTab('general')}
            className={`flex items-center gap-2 border-b-2 px-5 py-3.5 text-sm font-bold ${
              activeTab === 'general'
                ? 'border-[#059669] bg-white text-[#0F172A]'
                : 'border-transparent text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <FileText className="h-4 w-4 text-[#059669]" />
            General History
            <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold uppercase text-[#059669]">
              Accessible
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('secured')}
            className={`flex items-center gap-2 border-b-2 px-5 py-3.5 text-sm font-bold ${
              activeTab === 'secured'
                ? unlockedBy
                  ? 'border-[#059669] bg-white text-[#0F172A]'
                  : 'border-[#DC2626] bg-white text-[#0F172A]'
                : 'border-transparent text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            {unlockedBy ? (
              <Unlock className="h-4 w-4 text-[#059669]" />
            ) : (
              <Lock className="h-4 w-4 text-[#DC2626]" />
            )}
            Secured History
            {unlockedBy ? (
              <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold uppercase text-[#059669]">
                Verified
              </span>
            ) : (
              <span className="rounded border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-bold uppercase text-[#DC2626]">
                Locked
              </span>
            )}
          </button>
        </div>

        <div className="p-5 sm:p-6">
          {activeTab === 'general' && (
            <div>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <span className="inline-flex items-center gap-1 rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1 text-xs font-bold text-[#059669]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  General Emergency Information (Open Triage Access)
                </span>
                <div className="flex items-center gap-1.5 text-xs text-[#475569] tabular-nums">
                  <Clock className="h-3.5 w-3.5" />
                  Last Updated: {formatTimestamp(patient.updatedAt)}
                </div>
              </div>

              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    Full Name
                  </dt>
                  <dd className="mt-1 text-sm font-bold text-[#0F172A]">
                    {patient.fullName}
                  </dd>
                </div>

                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    Age
                  </dt>
                  <dd className="mt-1 text-sm font-bold text-[#0F172A] tabular-nums">
                    {patient.age} Years
                  </dd>
                </div>

                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    Date of Birth (DOB)
                  </dt>
                  <dd className="mt-1 text-sm font-bold text-[#0F172A] tabular-nums">
                    {patient.dob}
                  </dd>
                </div>

                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    Blood Group
                  </dt>
                  <dd className="mt-1 text-sm font-bold text-[#DC2626] tabular-nums">
                    {patient.bloodGroup}
                  </dd>
                </div>

                <div className="rounded border border-[#FECACA] bg-[#FEF2F2] p-3.5 sm:col-span-2">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#DC2626]">
                    Allergies
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-[#0F172A]">
                    {patient.allergies}
                  </dd>
                </div>

                <div className="rounded border border-[#FECACA] bg-[#FEF2F2] p-3.5 sm:col-span-2">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#DC2626]">
                    Medical Emergencies
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-[#0F172A]">
                    {patient.medicalEmergencies}
                  </dd>
                </div>

                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 sm:col-span-2">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    Current Medications
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-[#0F172A]">
                    {patient.currentMedications}
                  </dd>
                </div>

                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 sm:col-span-2">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    Emergency Contact
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-[#0F172A] tabular-nums">
                    {patient.emergencyContact}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          {activeTab === 'secured' && (
            <div>
              {!unlockedBy ? (
                <div className="mx-auto max-w-lg rounded border border-[#FECACA] bg-[#FEF2F2] p-5">
                  <div className="flex items-start gap-3">
                    <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" />
                    <div>
                      <h3 className="text-sm font-bold text-[#DC2626]">
                        Secured History — Locked by Default
                      </h3>
                      <p className="mt-1 text-xs text-[#475569]">
                        Confidential medical history requires verification using this patient&apos;s Phone Number + Password or any of the 3 authorized Admin credentials.
                      </p>
                    </div>
                  </div>

                  {!showUnlockPrompt ? (
                    <button
                      type="button"
                      onClick={() => setShowUnlockPrompt(true)}
                      className="mt-4 inline-flex items-center gap-2 rounded border border-[#DC2626] bg-[#DC2626] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B91C1C]"
                    >
                      <Unlock className="h-3.5 w-3.5" />
                      Verify Credentials to View Secured History
                    </button>
                  ) : (
                    <form
                      onSubmit={handleUnlockSubmit}
                      className="mt-4 space-y-3 border-t border-[#FECACA] pt-4"
                    >
                      {(unlockError || lockSeconds > 0) && (
                        <div className="flex items-start justify-between gap-2 rounded border border-[#DC2626] bg-white p-2.5 text-xs font-semibold text-[#DC2626]">
                          <div className="flex items-start gap-2">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>{unlockError}</span>
                          </div>
                          {lockSeconds > 0 && (
                            <span className="shrink-0 font-bold tabular-nums">
                              {lockSeconds}s
                            </span>
                          )}
                        </div>
                      )}

                      <div>
                        <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#334155]">
                          Phone Number (Patient or Authorized Admin)
                        </label>
                        <input
                          type="text"
                          required
                          value={unlockPhone}
                          onChange={(e) => setUnlockPhone(e.target.value)}
                          placeholder="Registered phone number"
                          className="w-full rounded border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] tabular-nums focus:border-[#0F172A] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#334155]">
                          Password
                        </label>
                        <input
                          type="password"
                          required
                          value={unlockPassword}
                          onChange={(e) => setUnlockPassword(e.target.value)}
                          placeholder="Password"
                          className="w-full rounded border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                        />
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="submit"
                          disabled={lockSeconds > 0}
                          className="inline-flex items-center gap-1.5 rounded border border-[#0F172A] bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50"
                        >
                          <Unlock className="h-3.5 w-3.5" />
                          {lockSeconds > 0 ? `Locked (${lockSeconds}s)` : 'Unlock Secured History'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowUnlockPrompt(false);
                            setUnlockError('');
                          }}
                          className="rounded border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC]"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ) : (
                <div className="rounded border border-[#A7F3D0] bg-[#ECFDF5] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#A7F3D0] pb-3">
                    <span className="inline-flex items-center gap-1.5 rounded border border-[#059669] bg-white px-2.5 py-1 text-xs font-bold text-[#059669]">
                      <CheckCircle2 className="h-4 w-4" />
                      Verified — {unlockedBy}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setUnlockedBy('');
                        setShowUnlockPrompt(false);
                      }}
                      className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-semibold text-[#475569] hover:text-[#DC2626]"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      Re-Lock Record
                    </button>
                  </div>

                  <div className="mt-4 rounded border border-[#E2E8F0] bg-white p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
                      Confidential Secured Medical History
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#0F172A]">
                      {patient.securedHistory}
                    </p>
                    <div className="mt-3 border-t border-[#E2E8F0] pt-2 text-xs text-[#64748B] tabular-nums">
                      Record Updated: {formatTimestamp(patient.updatedAt)}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
