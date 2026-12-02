import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Copy, Check, ExternalLink } from 'lucide-react';

export function getPatientHashUrl(patientId) {
  const hashRoute = `#/patient/${patientId}`;
  if (typeof window === 'undefined') return hashRoute;
  return `${window.location.origin}${window.location.pathname}${hashRoute}`;
}

export default function QRCodeCard({ patientId, patientName, compact = false, onNavigate }) {
  const [dataUrl, setDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const hashRoute = `#/patient/${patientId}`;
  const fullUrl = getPatientHashUrl(patientId);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(fullUrl, {
      width: compact ? 160 : 220,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [fullUrl, compact]);

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${patientId}-${(patientName || 'patient').replace(/\s+/g, '_')}-QR.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const input = document.createElement('input');
      input.value = fullUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="flex flex-col items-center rounded border border-[#E2E8F0] bg-white p-4">
      <div className="mb-2 w-full border-b border-[#E2E8F0] pb-2 text-center">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
          Emergency Profile QR Code
        </div>
        <div className="mt-0.5 text-xs font-bold text-[#0F172A] tabular-nums">
          {patientId}
        </div>
      </div>

      <div className="my-2 flex items-center justify-center rounded border border-[#E2E8F0] bg-white p-2">
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={`QR code for ${patientId}`}
            className={compact ? 'h-32 w-32' : 'h-44 w-44'}
          />
        ) : (
          <div className="flex h-44 w-44 items-center justify-center text-xs text-[#64748B]">
            Generating QR...
          </div>
        )}
      </div>

      <div className="mt-1 w-full truncate rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-center font-mono text-[11px] text-[#334155]">
        {hashRoute}
      </div>

      <div className="mt-3 flex w-full flex-wrap gap-2">
        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded border border-[#0F172A] bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E293B]"
        >
          <Download className="h-3.5 w-3.5" />
          Download PNG
        </button>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#059669]" />
              <span className="text-[#059669]">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy Link
            </>
          )}
        </button>
      </div>

      {onNavigate && (
        <button
          type="button"
          onClick={() => onNavigate(`/patient/${patientId}`)}
          className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#E2E8F0]"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Open {hashRoute}
        </button>
      )}
    </div>
  );
}
