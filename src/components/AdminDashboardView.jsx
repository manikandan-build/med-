import React, { useEffect, useState } from 'react';
import {
  Users,
  Shield,
  Search,
  Eye,
  X,
  Lock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Unlock,
  Zap,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import { BLOOD_GROUPS, getAllPatients } from '../data/storage';
import {
  clearFirewallLogs,
  getActiveLockouts,
  getFirewallLogs,
  inspectPayload,
  LOCKOUT_DURATION_SECONDS,
  MAX_FAILED_ATTEMPTS,
  resetRateLimit,
  runFirewallBlockSimulation,
} from '../security/firewall';
import QRCodeCard from './QRCodeCard';

const CONDITION_PRESETS = [
  { label: 'All Conditions', value: '' },
  { label: 'Diabetes', value: 'diabetes' },
  { label: 'Asthma', value: 'asthma' },
  { label: 'Anaphylaxis / Allergy', value: 'anaphylaxis' },
  { label: 'Cardiac / Artery', value: 'artery' },
  { label: 'Epilepsy', value: 'epilepsy' },
];

export default function AdminDashboardView({ admin, onNavigate }) {
  const [tab, setTab] = useState('patients'); // 'patients' | 'firewall'

  const [patients, setPatients] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [conditionFilter, setConditionFilter] = useState('');
  const [bloodGroupFilter, setBloodGroupFilter] = useState('');
  const [searchWafAlert, setSearchWafAlert] = useState('');
  const [selectedPatient, setSelectedPatient] = useState(null);

  const [logs, setLogs] = useState([]);
  const [lockouts, setLockouts] = useState([]);
  const [simulationNotice, setSimulationNotice] = useState('');

  const refreshPatients = () => {
    setPatients(getAllPatients());
  };

  const refreshFirewall = () => {
    setLogs(getFirewallLogs());
    setLockouts(getActiveLockouts());
  };

  useEffect(() => {
    refreshPatients();
    refreshFirewall();
  }, []);

  // Poll lockout countdowns while Firewall Monitor tab is active
  useEffect(() => {
    if (tab !== 'firewall') return undefined;
    refreshFirewall();
    const timer = setInterval(refreshFirewall, 1000);
    return () => clearInterval(timer);
  }, [tab]);

  const handleSearchChange = (value) => {
    const waf = inspectPayload(value, {
      source: 'Admin Registry Search',
      identifier: admin?.phone || 'admin',
    });
    if (!waf.allowed) {
      setSearchWafAlert(`Blocked by WAF: ${waf.reason}`);
      refreshFirewall();
      return;
    }
    setSearchWafAlert('');
    setSearchQuery(value);
  };

  const handleSimulateAttack = () => {
    const res = runFirewallBlockSimulation();
    setSimulationNotice(`Blocked "${res.attackType}" — Severity: ${res.severity}`);
    refreshFirewall();
  };

  const handleUnblock = (identifier) => {
    resetRateLimit(identifier);
    refreshFirewall();
  };

  const handleClearLogs = () => {
    clearFirewallLogs();
    setSimulationNotice('');
    refreshFirewall();
  };

  const filteredPatients = patients.filter((p) => {
    if (bloodGroupFilter && p.bloodGroup !== bloodGroupFilter) return false;
    if (conditionFilter.trim()) {
      const hay = `${p.medicalEmergencies} ${p.allergies} ${p.currentMedications}`.toLowerCase();
      if (!hay.includes(conditionFilter.trim().toLowerCase())) return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hay = `${p.id} ${p.fullName} ${p.phone} ${p.bloodGroup}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const blockedCount = logs.filter((l) => l.status === 'BLOCKED').length;
  const lockoutCount = logs.filter((l) => l.status === 'LOCKOUT').length;
  const allowedCount = logs.filter((l) => l.status === 'ALLOWED').length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      {/* Admin Top Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded border border-[#E2E8F0] bg-white p-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-bold uppercase text-[#059669]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Admin Session Verified
            </span>
            <span className="text-xs font-semibold text-[#475569] tabular-nums">
              {admin?.label} ({admin?.phone})
            </span>
          </div>
          <h1 className="mt-1 text-xl font-bold text-[#0F172A]">
            Hospital Emergency Registry &amp; Firewall Monitor
          </h1>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              refreshPatients();
              setTab('patients');
            }}
            className={`inline-flex items-center gap-1.5 rounded border px-3.5 py-2 text-xs font-bold ${
              tab === 'patients'
                ? 'border-[#0F172A] bg-[#0F172A] text-white'
                : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC]'
            }`}
          >
            <Users className="h-4 w-4" />
            Patient Registry ({patients.length})
          </button>

          <button
            type="button"
            onClick={() => {
              refreshFirewall();
              setTab('firewall');
            }}
            className={`inline-flex items-center gap-1.5 rounded border px-3.5 py-2 text-xs font-bold ${
              tab === 'firewall'
                ? 'border-[#0F172A] bg-[#0F172A] text-white'
                : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC]'
            }`}
          >
            <Shield className="h-4 w-4" />
            Firewall Monitor ({logs.length})
          </button>
        </div>
      </div>

      {tab === 'patients' && (
        <div className="space-y-4">
          {searchWafAlert && (
            <div className="flex items-center gap-2 rounded border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-bold text-[#DC2626]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{searchWafAlert}</span>
            </div>
          )}

          {/* Search and Filter Bar */}
          <div className="rounded border border-[#E2E8F0] bg-white p-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="relative md:col-span-6">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="Live search by Name, Phone Number, or Patient ID..."
                  className="w-full rounded border border-[#E2E8F0] bg-white py-2 pl-9 pr-3 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                />
              </div>

              <div className="md:col-span-3">
                <input
                  type="text"
                  value={conditionFilter}
                  onChange={(e) => setConditionFilter(e.target.value)}
                  placeholder="Filter medical condition..."
                  className="w-full rounded border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  value={bloodGroupFilter}
                  onChange={(e) => setBloodGroupFilter(e.target.value)}
                  className="w-full rounded border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-semibold text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                >
                  <option value="">All Blood Groups</option>
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      Blood Group: {bg}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                Medical Condition Filters:
              </span>
              {CONDITION_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setConditionFilter(preset.value)}
                  className={`rounded border px-2.5 py-1 text-xs font-semibold ${
                    conditionFilter.toLowerCase() === preset.value
                      ? 'border-[#0F172A] bg-[#0F172A] text-white'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Patient Table */}
          <div className="overflow-hidden rounded border border-[#E2E8F0] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                    <th className="px-4 py-3">Patient ID &amp; Name</th>
                    <th className="px-4 py-3">Phone / Age / DOB</th>
                    <th className="px-4 py-3">Blood</th>
                    <th className="px-4 py-3">Allergies &amp; Emergencies</th>
                    <th className="px-4 py-3 text-right">Actions &amp; QR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredPatients.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#64748B]">
                        No matching patient records found.
                      </td>
                    </tr>
                  ) : (
                    filteredPatients.map((p) => (
                      <tr key={p.id} className="hover:bg-[#F8FAFC]">
                        <td className="px-4 py-3 align-top">
                          <div className="text-xs font-bold text-[#475569] tabular-nums">
                            {p.id}
                          </div>
                          <div className="font-bold text-[#0F172A]">{p.fullName}</div>
                        </td>
                        <td className="px-4 py-3 align-top text-xs text-[#334155] tabular-nums">
                          <div className="font-semibold text-[#0F172A]">{p.phone}</div>
                          <div className="mt-0.5 text-[#475569]">
                            Age {p.age} · DOB {p.dob}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <span className="inline-block rounded border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-xs font-bold text-[#DC2626] tabular-nums">
                            {p.bloodGroup}
                          </span>
                        </td>
                        <td className="max-w-xs px-4 py-3 align-top text-xs">
                          <div className="font-semibold text-[#DC2626]">
                            Allergy: {p.allergies}
                          </div>
                          <div className="mt-1 text-[#0F172A]">
                            Risk: {p.medicalEmergencies}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedPatient(p)}
                            className="inline-flex items-center gap-1 rounded border border-[#0F172A] bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E293B]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Inspect Full Record &amp; QR
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'firewall' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">
                Web Application Firewall (WAF) &amp; Rate-Limit Monitor
              </h2>
              <p className="text-xs text-[#475569]">
                Powered by <span className="font-mono">src/security/firewall.js</span> — inspects XSS/SQLi payloads and locks out after {MAX_FAILED_ATTEMPTS} failed attempts ({LOCKOUT_DURATION_SECONDS}s).
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleSimulateAttack}
                className="inline-flex items-center gap-1.5 rounded border border-[#DC2626] bg-[#DC2626] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#B91C1C]"
              >
                <Zap className="h-3.5 w-3.5" />
                Test Firewall Block
              </button>
              <button
                type="button"
                onClick={refreshFirewall}
                className="inline-flex items-center gap-1.5 rounded border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
              <button
                type="button"
                onClick={handleClearLogs}
                className="inline-flex items-center gap-1.5 rounded border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#475569] hover:text-[#DC2626]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Logs
              </button>
            </div>
          </div>

          {simulationNotice && (
            <div className="flex items-center gap-2 rounded border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-bold text-[#DC2626]">
              <Shield className="h-4 w-4 shrink-0" />
              <span>Simulation Result: {simulationNotice}</span>
            </div>
          )}

          {/* Summary Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded border border-[#A7F3D0] bg-[#ECFDF5] p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#059669]">
                WAF Status
              </div>
              <div className="mt-1 text-lg font-bold text-[#059669]">ACTIVE</div>
            </div>
            <div className="rounded border border-[#FECACA] bg-[#FEF2F2] p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#DC2626]">
                Blocked Attacks
              </div>
              <div className="mt-1 text-lg font-bold text-[#DC2626] tabular-nums">
                {blockedCount}
              </div>
            </div>
            <div className="rounded border border-[#FECACA] bg-[#FEF2F2] p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#DC2626]">
                Rate-Limit Lockouts
              </div>
              <div className="mt-1 text-lg font-bold text-[#DC2626] tabular-nums">
                {lockoutCount}
              </div>
            </div>
            <div className="rounded border border-[#E2E8F0] bg-white p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#059669]">
                Allowed Events
              </div>
              <div className="mt-1 text-lg font-bold text-[#0F172A] tabular-nums">
                {allowedCount}
              </div>
            </div>
          </div>

          {/* Active Lockouts */}
          <div className="rounded border border-[#E2E8F0] bg-white p-4">
            <h3 className="border-b border-[#E2E8F0] pb-2 text-xs font-bold uppercase tracking-wide text-[#0F172A]">
              Active Brute-Force Lockouts ({lockouts.length})
            </h3>
            {lockouts.length === 0 ? (
              <p className="mt-3 text-xs text-[#64748B]">
                No accounts or identifiers are currently locked out.
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {lockouts.map((item) => (
                  <div
                    key={item.identifier}
                    className="flex items-center justify-between rounded border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#DC2626] tabular-nums">
                        {item.identifier}
                      </div>
                      <div className="text-[#475569] tabular-nums">
                        {item.attempts} failed attempts · {item.remainingSeconds}s remaining
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUnblock(item.identifier)}
                      className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A]"
                    >
                      <Unlock className="h-3 w-3" />
                      Unlock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Audit Logs Table */}
          <div className="overflow-hidden rounded border border-[#E2E8F0] bg-white">
            <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-[#475569]">
              Firewall Audit Log (localStorage)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-bold uppercase text-[#64748B]">
                    <th className="px-3 py-2.5">Timestamp</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Severity</th>
                    <th className="px-3 py-2.5">Attack Type</th>
                    <th className="px-3 py-2.5">Source / Identifier</th>
                    <th className="px-3 py-2.5">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {logs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-[#64748B]">
                        No firewall audit events recorded yet.
                      </td>
                    </tr>
                  ) : (
                    logs.map((log) => (
                      <tr key={log.id} className="hover:bg-[#F8FAFC]">
                        <td className="whitespace-nowrap px-3 py-2 text-[#475569] tabular-nums">
                          {new Date(log.timestamp).toLocaleString('en-IN')}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-block rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                              log.status === 'ALLOWED'
                                ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#059669]'
                                : 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-semibold text-[#0F172A]">
                          {log.severity}
                        </td>
                        <td className="px-3 py-2 font-semibold text-[#0F172A]">
                          {log.attackType}
                        </td>
                        <td className="px-3 py-2 text-[#334155]">
                          <div>{log.source}</div>
                          <div className="font-mono text-[11px] text-[#64748B]">
                            {log.identifier}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-[#334155]">{log.details}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Admin Patient Inspection Modal */}
      {selectedPatient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded border border-[#E2E8F0] bg-white">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#E2E8F0] bg-white px-5 py-3.5">
              <div>
                <div className="text-xs font-bold text-[#475569] tabular-nums">
                  Admin Inspection · {selectedPatient.id} · Phone {selectedPatient.phone}
                </div>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  {selectedPatient.fullName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPatient(null)}
                className="rounded border border-[#E2E8F0] p-1.5 text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-5 p-5 md:grid-cols-12">
              <div className="space-y-4 md:col-span-8">
                <div className="rounded border border-[#A7F3D0] bg-[#ECFDF5] p-4">
                  <div className="mb-3 flex items-center justify-between border-b border-[#A7F3D0] pb-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-[#059669]">
                      General History
                    </span>
                    <span className="rounded border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-xs font-bold text-[#DC2626] tabular-nums">
                      Blood Group: {selectedPatient.bloodGroup}
                    </span>
                  </div>
                  <dl className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="font-semibold text-[#475569]">Age / DOB</dt>
                      <dd className="font-bold text-[#0F172A] tabular-nums">
                        {selectedPatient.age} yrs ({selectedPatient.dob})
                      </dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-[#475569]">Emergency Contact</dt>
                      <dd className="font-bold text-[#0F172A] tabular-nums">
                        {selectedPatient.emergencyContact}
                      </dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="flex items-center gap-1 font-semibold text-[#DC2626]">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Allergies
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[#0F172A]">
                        {selectedPatient.allergies}
                      </dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="font-semibold text-[#DC2626]">Medical Emergencies</dt>
                      <dd className="mt-0.5 font-semibold text-[#0F172A]">
                        {selectedPatient.medicalEmergencies}
                      </dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="font-semibold text-[#475569]">Current Medications</dt>
                      <dd className="mt-0.5 text-[#0F172A]">
                        {selectedPatient.currentMedications}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                  <div className="mb-2 flex items-center justify-between border-b border-[#E2E8F0] pb-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#0F172A]">
                      <Lock className="h-3.5 w-3.5 text-[#DC2626]" />
                      Secured History (Admin Authorized View)
                    </span>
                    <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold uppercase text-[#059669]">
                      Admin Unlocked
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#0F172A]">
                    {selectedPatient.securedHistory}
                  </p>
                </div>
              </div>

              <div className="md:col-span-4">
                <QRCodeCard
                  patientId={selectedPatient.id}
                  patientName={selectedPatient.fullName}
                  compact
                  onNavigate={(route) => {
                    setSelectedPatient(null);
                    onNavigate(route);
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
