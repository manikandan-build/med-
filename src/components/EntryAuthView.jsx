import React, { useEffect, useState } from 'react';
import {
  LogIn,
  UserPlus,
  ShieldAlert,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  QrCode,
  Clock,
} from 'lucide-react';
import {
  BLOOD_GROUPS,
  getPatientByPhone,
  registerPatient,
} from '../data/storage';
import {
  checkRateLimit,
  inspectPayload,
  logSecurityEvent,
  recordFailedAttempt,
  resetRateLimit,
  verifyAdminAccess,
} from '../security/firewall';

const INITIAL_REG = {
  phone: '',
  password: '',
  confirmPassword: '',
  fullName: '',
  age: '',
  dob: '',
  bloodGroup: 'O+',
  allergies: '',
  medicalEmergencies: '',
  currentMedications: '',
  emergencyContact: '',
  securedHistory: '',
};

export default function EntryAuthView({ onAuthSuccess, onOpenScanner }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'admin'
  const [regStep, setRegStep] = useState(1);

  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [adminPhone, setAdminPhone] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const [reg, setReg] = useState(INITIAL_REG);

  const [error, setError] = useState('');
  const [lockKey, setLockKey] = useState('');
  const [lockSeconds, setLockSeconds] = useState(0);

  // Live lockout countdown timer
  useEffect(() => {
    if (!lockKey || lockSeconds <= 0) return undefined;
    const timer = setInterval(() => {
      const status = checkRateLimit(lockKey);
      if (status.locked) {
        setLockSeconds(status.remainingSeconds);
      } else {
        setLockSeconds(0);
        setLockKey('');
        setError('');
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [lockKey, lockSeconds]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setRegStep(1);
    setLockSeconds(0);
    setLockKey('');
  };

  const handlePatientLogin = (e) => {
    e.preventDefault();
    setError('');

    const cleanPhone = loginPhone.replace(/\s+/g, '').trim();
    const waf = inspectPayload(
      { phone: cleanPhone, password: loginPassword },
      { source: 'Patient Login', identifier: cleanPhone || 'patient-login' }
    );
    if (!waf.allowed) {
      setError(`Blocked by Firewall: ${waf.reason}`);
      return;
    }

    const rateKey = `login:${cleanPhone || 'unknown'}`;
    const rateStatus = checkRateLimit(rateKey);
    if (rateStatus.locked) {
      setLockKey(rateKey);
      setLockSeconds(rateStatus.remainingSeconds);
      setError(rateStatus.message);
      return;
    }

    const patient = getPatientByPhone(cleanPhone);
    if (!patient || patient.password !== loginPassword) {
      const failStatus = recordFailedAttempt(rateKey, 'Patient Login');
      if (failStatus.locked) {
        setLockKey(rateKey);
        setLockSeconds(failStatus.remainingSeconds);
        setError(failStatus.message);
      } else {
        setError(
          `Invalid phone number or password. (${failStatus.remainingAttempts} attempt(s) remaining before lockout)`
        );
      }
      return;
    }

    resetRateLimit(rateKey);
    logSecurityEvent({
      status: 'ALLOWED',
      source: 'Patient Login',
      attackType: 'None',
      severity: 'INFO',
      identifier: patient.phone,
      details: `Authenticated patient ${patient.id} (${patient.fullName})`,
    });

    onAuthSuccess(
      {
        authenticated: true,
        role: 'patient',
        patientId: patient.id,
        fullName: patient.fullName,
      },
      `/patient/${patient.id}`
    );
  };

  const handleRegStep1 = (e) => {
    e.preventDefault();
    setError('');

    const waf = inspectPayload(
      { phone: reg.phone, password: reg.password },
      { source: 'Patient Sign In (Credentials)', identifier: reg.phone || 'signup' }
    );
    if (!waf.allowed) {
      setError(`Blocked by Firewall: ${waf.reason}`);
      return;
    }

    const cleanPhone = reg.phone.replace(/\s+/g, '').trim();
    if (!/^\+?\d{8,15}$/.test(cleanPhone)) {
      setError('Enter a valid phone number (8 to 15 digits).');
      return;
    }
    if (!reg.password || reg.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (reg.password !== reg.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (getPatientByPhone(cleanPhone)) {
      setError('This phone number is already registered. Please use Login.');
      return;
    }
    setRegStep(2);
  };

  const handleRegisterSubmit = (e) => {
    e.preventDefault();
    setError('');

    const waf = inspectPayload(reg, {
      source: 'Patient Sign In (Medical Profile)',
      identifier: reg.phone || 'signup',
    });
    if (!waf.allowed) {
      setError(`Blocked by Firewall: ${waf.reason}`);
      return;
    }

    const numericAge = Number(reg.age);
    if (!Number.isInteger(numericAge) || numericAge < 0 || numericAge > 130) {
      setError('Age must be a whole number between 0 and 130.');
      return;
    }

    try {
      const created = registerPatient(reg);
      logSecurityEvent({
        status: 'ALLOWED',
        source: 'New Patient Registration',
        attackType: 'None',
        severity: 'INFO',
        identifier: created.phone,
        details: `Created patient profile ${created.id} (${created.fullName})`,
      });
      onAuthSuccess(
        {
          authenticated: true,
          role: 'patient',
          patientId: created.id,
          fullName: created.fullName,
        },
        `/patient/${created.id}`
      );
    } catch (err) {
      setError(err.message || 'Registration failed.');
    }
  };

  const handleAdminLogin = (e) => {
    e.preventDefault();
    setError('');

    const cleanPhone = adminPhone.replace(/\s+/g, '').trim();
    const result = verifyAdminAccess(cleanPhone, adminPassword);
    if (!result.authorized) {
      if (result.locked) {
        setLockKey(`admin:${cleanPhone || 'unknown'}`);
        setLockSeconds(result.remainingSeconds || 120);
      }
      setError(result.error || 'Access denied. Invalid admin credentials.');
      return;
    }

    onAuthSuccess(
      { authenticated: true, role: 'admin', admin: result.admin },
      '/admin'
    );
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
            Patient Emergency Profile &amp; Triage Access
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Log in, register a new EmergencyMed QR profile, or authenticate with Duty Admin credentials.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenScanner}
          className="inline-flex items-center gap-2 rounded border border-[#0F172A] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
        >
          <QrCode className="h-4 w-4" />
          Scan / Test Existing QR
        </button>
      </div>

      {/* Three Entry Tabs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => switchMode('login')}
          className={`flex items-start gap-3 rounded border p-4 text-left transition-colors ${
            mode === 'login'
              ? 'border-[#0F172A] bg-white ring-1 ring-[#0F172A]'
              : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
          }`}
        >
          <LogIn className="mt-0.5 h-5 w-5 shrink-0 text-[#0F172A]" />
          <div>
            <div className="text-sm font-bold text-[#0F172A]">1. Login</div>
            <div className="mt-0.5 text-xs text-[#475569]">
              Registered Phone Number &amp; Password
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => switchMode('register')}
          className={`flex items-start gap-3 rounded border p-4 text-left transition-colors ${
            mode === 'register'
              ? 'border-[#0F172A] bg-white ring-1 ring-[#0F172A]'
              : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
          }`}
        >
          <UserPlus className="mt-0.5 h-5 w-5 shrink-0 text-[#059669]" />
          <div>
            <div className="text-sm font-bold text-[#0F172A]">
              2. Sign In (New Patient)
            </div>
            <div className="mt-0.5 text-xs text-[#475569]">
              Create medical profile &amp; generate scannable QR
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => switchMode('admin')}
          className={`flex items-start gap-3 rounded border p-4 text-left transition-colors ${
            mode === 'admin'
              ? 'border-[#0F172A] bg-white ring-1 ring-[#0F172A]'
              : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
          }`}
        >
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" />
          <div>
            <div className="text-sm font-bold text-[#0F172A]">3. Admin Access</div>
            <div className="mt-0.5 text-xs text-[#475569]">
              Restricted duty officer registry &amp; firewall monitor
            </div>
          </div>
        </button>
      </div>

      {/* Main Card */}
      <div className="mt-5 rounded border border-[#E2E8F0] bg-white p-6">
        {(error || lockSeconds > 0) && (
          <div
            role="alert"
            className="mb-5 flex items-start justify-between gap-3 rounded border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm font-semibold text-[#DC2626]"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            {lockSeconds > 0 && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded border border-[#DC2626] bg-white px-2.5 py-0.5 text-xs font-bold text-[#DC2626] tabular-nums">
                <Clock className="h-3.5 w-3.5" />
                {lockSeconds}s
              </span>
            )}
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handlePatientLogin} className="mx-auto max-w-md space-y-4">
            <div className="border-b border-[#E2E8F0] pb-3">
              <h2 className="text-base font-bold text-[#0F172A]">Patient Login</h2>
              <p className="text-xs text-[#475569]">
                Enter your registered Phone Number and Password to open your profile.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#334155]">
                Phone Number
              </label>
              <input
                type="text"
                required
                value={loginPhone}
                onChange={(e) => setLoginPhone(e.target.value)}
                placeholder="e.g. 9820112233"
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
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full rounded border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={lockSeconds > 0}
              className="inline-flex w-full items-center justify-center gap-2 rounded border border-[#0F172A] bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50"
            >
              {lockSeconds > 0 ? `Locked (${lockSeconds}s)` : 'Login to Patient Profile'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        )}

        {mode === 'register' && (
          <div>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">
                  Sign In — New Patient Registration
                </h2>
                <p className="text-xs text-[#475569]">
                  {regStep === 1
                    ? 'Step 1 of 2: Account Phone Number and Password'
                    : 'Step 2 of 2: Emergency Medical Profile & Confidential History'}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span
                  className={`rounded border px-2.5 py-1 ${
                    regStep === 1
                      ? 'border-[#0F172A] bg-[#0F172A] text-white'
                      : 'border-[#059669] bg-[#ECFDF5] text-[#059669]'
                  }`}
                >
                  {regStep > 1 ? '1. Credentials ✓' : '1. Credentials'}
                </span>
                <span
                  className={`rounded border px-2.5 py-1 ${
                    regStep === 2
                      ? 'border-[#0F172A] bg-[#0F172A] text-white'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                  }`}
                >
                  2. Medical Profile
                </span>
              </div>
            </div>

            {regStep === 1 ? (
              <form onSubmit={handleRegStep1} className="mx-auto max-w-md space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#334155]">
                    Phone Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={reg.phone}
                    onChange={(e) => setReg({ ...reg, phone: e.target.value })}
                    placeholder="10-digit mobile number"
                    className="w-full rounded border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] tabular-nums focus:border-[#0F172A] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#334155]">
                    Password * (min 6 characters)
                  </label>
                  <input
                    type="password"
                    required
                    value={reg.password}
                    onChange={(e) => setReg({ ...reg, password: e.target.value })}
                    placeholder="Create password"
                    className="w-full rounded border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#334155]">
                    Confirm Password *
                  </label>
                  <input
                    type="password"
                    required
                    value={reg.confirmPassword}
                    onChange={(e) => setReg({ ...reg, confirmPassword: e.target.value })}
                    placeholder="Re-enter password"
                    className="w-full rounded border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-2 rounded border border-[#0F172A] bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E293B]"
                >
                  Continue to Medical Profile Form
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#334155]">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={reg.fullName}
                      onChange={(e) => setReg({ ...reg, fullName: e.target.value })}
                      placeholder="Patient full legal name"
                      className="w-full rounded border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#334155]">
                      Age *
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="130"
                      required
                      value={reg.age}
                      onChange={(e) => setReg({ ...reg, age: e.target.value })}
                      placeholder="Years"
                      className="w-full rounded border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] tabular-nums focus:border-[#0F172A] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#334155]">
                      Date of Birth (DOB) *
                    </label>
                    <input
                      type="date"
                      required
                      value={reg.dob}
                      onChange={(e) => setReg({ ...reg, dob: e.target.value })}
                      className="w-full rounded border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] tabular-nums focus:border-[#0F172A] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#334155]">
                      Blood Group *
                    </label>
                    <select
                      value={reg.bloodGroup}
                      onChange={(e) => setReg({ ...reg, bloodGroup: e.target.value })}
                      className="w-full rounded border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-semibold text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                    >
                      {BLOOD_GROUPS.map((bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#334155]">
                      Emergency Contact *
                    </label>
                    <input
                      type="text"
                      required
                      value={reg.emergencyContact}
                      onChange={(e) => setReg({ ...reg, emergencyContact: e.target.value })}
                      placeholder="Name (Relation) — Phone Number"
                      className="w-full rounded border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] tabular-nums focus:border-[#0F172A] focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#DC2626]">
                      Allergies (Critical Triage Alert) *
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={reg.allergies}
                      onChange={(e) => setReg({ ...reg, allergies: e.target.value })}
                      placeholder="Drug, food, or contrast allergies (or 'None known')"
                      className="w-full rounded border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#DC2626]">
                      Medical Emergencies (Known Conditions / Risks) *
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={reg.medicalEmergencies}
                      onChange={(e) => setReg({ ...reg, medicalEmergencies: e.target.value })}
                      placeholder="e.g. Type 1 Diabetes, Severe Asthma, Epilepsy, Cardiac Stent"
                      className="w-full rounded border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#DC2626] focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#334155]">
                      Current Medications *
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={reg.currentMedications}
                      onChange={(e) => setReg({ ...reg, currentMedications: e.target.value })}
                      placeholder="Active prescriptions and dosages (or 'None')"
                      className="w-full rounded border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2 rounded border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                    <label className="mb-1 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-[#0F172A]">
                      <span>Confidential / Secured Medical History *</span>
                      <span className="rounded border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-bold text-[#DC2626]">
                        LOCKED BY DEFAULT
                      </span>
                    </label>
                    <p className="mb-2 text-xs text-[#475569]">
                      Requires Patient Phone + Password or Authorized Admin credentials to unlock on QR scan.
                    </p>
                    <textarea
                      rows={3}
                      required
                      value={reg.securedHistory}
                      onChange={(e) => setReg({ ...reg, securedHistory: e.target.value })}
                      placeholder="Surgical history, hospitalizations, lab baselines, sensitive clinical notes"
                      className="w-full rounded border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setRegStep(1);
                    }}
                    className="inline-flex items-center gap-1.5 rounded border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Credentials
                  </button>

                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded border border-[#059669] bg-[#059669] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#047857]"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Save Profile &amp; Generate QR Code
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {mode === 'admin' && (
          <form onSubmit={handleAdminLogin} className="mx-auto max-w-md space-y-4">
            <div className="border-b border-[#E2E8F0] pb-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#0F172A]">Admin Access</h2>
                <span className="rounded border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#DC2626]">
                  Restricted
                </span>
              </div>
              <p className="mt-1 text-xs text-[#475569]">
                Authorized Duty Admin credentials required. Unauthorized attempts are logged and rate-limited.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#334155]">
                Admin Phone Number
              </label>
              <input
                type="text"
                required
                value={adminPhone}
                onChange={(e) => setAdminPhone(e.target.value)}
                placeholder="Authorized admin phone"
                className="w-full rounded border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] tabular-nums focus:border-[#0F172A] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#334155]">
                Admin Password
              </label>
              <input
                type="password"
                required
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="Admin password"
                className="w-full rounded border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={lockSeconds > 0}
              className="inline-flex w-full items-center justify-center gap-2 rounded border border-[#0F172A] bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50"
            >
              {lockSeconds > 0 ? `Locked (${lockSeconds}s)` : 'Authenticate Admin Access'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
