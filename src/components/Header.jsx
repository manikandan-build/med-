import React from 'react';
import { QrCode, LogOut, ShieldCheck, ArrowLeft } from 'lucide-react';

export default function Header({
  session,
  currentRoute,
  onNavigate,
  onOpenScanner,
  onLogout,
}) {
  const isHome = currentRoute === '/' || currentRoute === '';

  return (
    <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2.5 text-left focus:outline-none"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded border border-[#E2E8F0] bg-[#DC2626] text-white">
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5 fill-current"
                aria-hidden="true"
              >
                <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z" />
              </svg>
            </span>
            <div>
              <div className="text-base font-bold leading-tight tracking-tight text-[#0F172A]">
                EmergencyMed QR — Patient Emergency Profile (PEP)
              </div>
              <div className="text-xs font-medium text-[#475569]">
                Clinical Emergency Triage &amp; QR Access
              </div>
            </div>
          </button>

          <span className="hidden rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#475569] lg:inline-block">
            DEMO / FICTIONAL DATA — Academic Prototype
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-block rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#475569] lg:hidden">
            DEMO / FICTIONAL DATA — Academic Prototype
          </span>

          <button
            type="button"
            onClick={onOpenScanner}
            className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            <QrCode className="h-4 w-4 text-[#0F172A]" />
            Scan / Test QR
          </button>

          {!isHome && (
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-1.5 rounded border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Entry Screen
            </button>
          )}

          {session?.authenticated && (
            <div className="flex items-center gap-2 border-l border-[#E2E8F0] pl-2">
              {session.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => onNavigate('/admin')}
                  className="inline-flex items-center gap-1.5 rounded border border-[#059669] bg-[#ECFDF5] px-2.5 py-1.5 text-xs font-semibold text-[#059669]"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Admin Panel
                </button>
              )}
              {session.role === 'patient' && session.patientId && (
                <button
                  type="button"
                  onClick={() => onNavigate(`/patient/${session.patientId}`)}
                  className="inline-flex items-center gap-1.5 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] tabular-nums"
                >
                  {session.patientId}
                </button>
              )}
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] hover:text-[#DC2626]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
