import React, { useEffect, useState } from 'react';
import { getSavedSession, initializePatients, saveSession } from './data/storage';
import Header from './components/Header';
import EntryAuthView from './components/EntryAuthView';
import PatientProfileView from './components/PatientProfileView';
import AdminDashboardView from './components/AdminDashboardView';
import QRScannerModal from './components/QRScannerModal';

function getHashRoute() {
  if (typeof window === 'undefined') return '/';
  const hash = window.location.hash || '';
  if (!hash || hash === '#' || hash === '#/') return '/';
  const cleaned = hash.startsWith('#') ? hash.slice(1) : hash;
  return cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
}

export default function App() {
  const [route, setRoute] = useState(getHashRoute);
  const [session, setSession] = useState(() => getSavedSession());
  const [scannerOpen, setScannerOpen] = useState(false);

  useEffect(() => {
    initializePatients();
    const onHashChange = () => {
      setRoute(getHashRoute());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = (nextRoute) => {
    const normalized = nextRoute.startsWith('/') ? nextRoute : `/${nextRoute}`;
    const targetHash = `#${normalized}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    } else {
      setRoute(normalized);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleAuthSuccess = (nextSession, redirectRoute) => {
    setSession(nextSession);
    saveSession(nextSession);
    if (redirectRoute) {
      navigate(redirectRoute);
    }
  };

  const handleLogout = () => {
    const cleared = { authenticated: false };
    setSession(cleared);
    saveSession(cleared);
    navigate('/');
  };

  const patientMatch = route.match(/^\/patient\/([^/]+)\/?$/i);
  const isAdminRoute = route === '/admin' || route === '/admin/';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <Header
        session={session}
        currentRoute={route}
        onNavigate={navigate}
        onOpenScanner={() => setScannerOpen(true)}
        onLogout={handleLogout}
      />

      <main className="pb-12">
        {patientMatch ? (
          <PatientProfileView
            patientId={decodeURIComponent(patientMatch[1])}
            onNavigate={navigate}
          />
        ) : isAdminRoute && session?.authenticated && session.role === 'admin' ? (
          <AdminDashboardView admin={session.admin} onNavigate={navigate} />
        ) : (
          <EntryAuthView
            onAuthSuccess={handleAuthSuccess}
            onOpenScanner={() => setScannerOpen(true)}
          />
        )}
      </main>

      <QRScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onNavigate={navigate}
      />
    </div>
  );
}
