import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, Upload, X, Search, ArrowRight, AlertCircle } from 'lucide-react';
import { getAllPatients } from '../data/storage';
import { inspectPayload } from '../security/firewall';

function extractPatientRoute(decodedText) {
  const raw = String(decodedText || '').trim();
  if (!raw) return null;

  const match = raw.match(/\/patient\/([A-Za-z0-9_-]+)/i);
  if (match) {
    return `/patient/${match[1].toUpperCase()}`;
  }

  if (/^PEP-\d+$/i.test(raw)) {
    return `/patient/${raw.toUpperCase()}`;
  }
  return null;
}

export default function QRScannerModal({ isOpen, onClose, onNavigate }) {
  const [tab, setTab] = useState('quick'); // 'quick' | 'camera'
  const [patients, setPatients] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [manualUrl, setManualUrl] = useState('#/patient/PEP-1001');
  const [error, setError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [scanStatus, setScanStatus] = useState('');

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setScanStatus('');
    const list = getAllPatients();
    setPatients(list);
    if (list.length && !selectedId) {
      setSelectedId(list[0].id);
    }

    return () => {
      stopCamera();
    };
  }, [isOpen]);

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const handleDecoded = (text) => {
    const waf = inspectPayload(text, { source: 'QR Scanner Decode' });
    if (!waf.allowed) {
      setError(`Blocked by Firewall: ${waf.reason}`);
      return;
    }

    const route = extractPatientRoute(text);
    if (route) {
      stopCamera();
      onNavigate(route);
      onClose();
    } else {
      setError(`QR decoded "${text}", which is not a valid #/patient/<id> route.`);
    }
  };

  const startCamera = async () => {
    setError('');
    setScanStatus('Requesting camera access...');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
      setScanStatus('Scanning live camera feed for EmergencyMed QR...');

      const scanFrame = () => {
        if (!videoRef.current || !canvasRef.current || !streamRef.current) return;
        const video = videoRef.current;
        if (video.readyState === video.HAVE_ENOUGH_DATA) {
          const canvas = canvasRef.current;
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height);
          if (code && code.data) {
            handleDecoded(code.data);
            return;
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };
      rafRef.current = requestAnimationFrame(scanFrame);
    } catch {
      setScanStatus('');
      setError(
        'Camera unavailable or permission denied. Upload a downloaded QR PNG below or use the Quick QR Test Switcher.'
      );
    }
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        if (code && code.data) {
          handleDecoded(code.data);
        } else {
          setError('Could not detect a valid QR code in the uploaded image.');
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    setError('');
    const waf = inspectPayload(manualUrl, { source: 'QR URL Tester' });
    if (!waf.allowed) {
      setError(`Blocked by Firewall: ${waf.reason}`);
      return;
    }

    const route = extractPatientRoute(manualUrl);
    if (!route) {
      setError('Enter a valid route (e.g. #/patient/PEP-1001) or Patient ID (PEP-1001).');
      return;
    }
    stopCamera();
    onNavigate(route);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded border border-[#E2E8F0] bg-white">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">
              Scan / Test Patient QR Route
            </h2>
            <p className="text-xs text-[#475569]">
              Verify direct hash routing to <span className="font-mono">#/patient/&lt;id&gt;</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="rounded border border-[#E2E8F0] p-1.5 text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 pt-2">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              setTab('quick');
            }}
            className={`mr-2 border-b-2 px-3 py-2 text-xs font-semibold ${
              tab === 'quick'
                ? 'border-[#0F172A] text-[#0F172A]'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            Quick QR Test Switcher
          </button>
          <button
            type="button"
            onClick={() => setTab('camera')}
            className={`border-b-2 px-3 py-2 text-xs font-semibold ${
              tab === 'camera'
                ? 'border-[#0F172A] text-[#0F172A]'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            Camera / QR PNG Scanner
          </button>
        </div>

        <div className="p-5">
          {error && (
            <div className="mb-4 flex items-start gap-2 rounded border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs font-semibold text-[#DC2626]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {tab === 'quick' ? (
            <div className="space-y-5">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#475569]">
                  Select Patient Profile to Simulate QR Scan
                </label>
                <div className="flex gap-2">
                  <select
                    value={selectedId}
                    onChange={(e) => setSelectedId(e.target.value)}
                    className="flex-1 rounded border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                  >
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.id} — {p.fullName} ({p.bloodGroup})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedId}
                    onClick={() => {
                      onNavigate(`/patient/${selectedId}`);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 rounded border border-[#0F172A] bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50"
                  >
                    Open Profile
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="border-t border-[#E2E8F0] pt-4">
                <form onSubmit={handleManualSubmit}>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#475569]">
                    Test QR Hash URL or Patient ID
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
                      <input
                        type="text"
                        value={manualUrl}
                        onChange={(e) => setManualUrl(e.target.value)}
                        placeholder="#/patient/PEP-1001"
                        className="w-full rounded border border-[#E2E8F0] bg-white py-2 pl-9 pr-3 font-mono text-xs text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#E2E8F0]"
                    >
                      Navigate
                    </button>
                  </div>
                </form>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="overflow-hidden rounded border border-[#E2E8F0] bg-[#F8FAFC]">
                {cameraActive ? (
                  <video
                    ref={videoRef}
                    className="h-56 w-full object-cover"
                    playsInline
                    muted
                  />
                ) : (
                  <div className="flex h-44 flex-col items-center justify-center p-4 text-center">
                    <Camera className="mb-2 h-8 w-8 text-[#64748B]" />
                    <p className="text-xs text-[#475569]">
                      Point your camera at an EmergencyMed QR code, or upload a downloaded QR PNG image below.
                    </p>
                  </div>
                )}
                <canvas ref={canvasRef} className="hidden" />
              </div>

              {scanStatus && (
                <div className="text-center text-xs font-medium text-[#059669]">
                  {scanStatus}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {!cameraActive ? (
                  <button
                    type="button"
                    onClick={startCamera}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded border border-[#0F172A] bg-[#0F172A] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1E293B]"
                  >
                    <Camera className="h-4 w-4" />
                    Start Camera Scanner
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded border border-[#DC2626] bg-[#DC2626] px-3 py-2 text-xs font-semibold text-white"
                  >
                    Stop Camera
                  </button>
                )}

                <label className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]">
                  <Upload className="h-4 w-4" />
                  Upload QR PNG
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
