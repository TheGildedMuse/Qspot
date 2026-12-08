import React, {useEffect, useRef, useState} from 'react';
import QRCode from 'qrcode';
import {Check, Copy, Download, ExternalLink, Printer} from 'lucide-react';

interface QRCodeCardProps {
  businessId: string;
  businessName: string;
  category: string;
  tagline: string;
  onOpenStorefront: () => void;
}

export const QRCodeCard: React.FC<QRCodeCardProps> = ({
  businessId,
  businessName,
  category,
  tagline,
  onOpenStorefront,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const liveUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/spot/${businessId}`
      : `/spot/${businessId}`;

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(liveUrl, {
      width: 480,
      margin: 2,
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'H',
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch((err) => {
        console.error('QR generation failed:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [liveUrl]);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(liveUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleDownloadCard = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !qrDataUrl) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = 900;
    const height = 1180;
    canvas.width = width;
    canvas.height = height;

    // Warm hospitality stone background
    ctx.fillStyle = '#FAF8F5';
    ctx.fillRect(0, 0, width, height);

    // Inner crisp white card
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(60, 60, width - 120, height - 120, 40);
    ctx.fill();
    ctx.stroke();

    // Brand mark header
    ctx.fillStyle = '#D97706';
    ctx.font = '700 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('QSPOT LIVE STOREFRONT', width / 2, 150);

    // Business Name
    ctx.fillStyle = '#0F172A';
    ctx.font = '800 48px sans-serif';
    ctx.fillText(businessName.slice(0, 28), width / 2, 225);

    // Category
    ctx.fillStyle = '#475569';
    ctx.font = '500 26px sans-serif';
    ctx.fillText(category, width / 2, 275);

    // Draw high-contrast QR image
    const img = new Image();
    img.onload = () => {
      const qrSize = 520;
      const qrX = (width - qrSize) / 2;
      const qrY = 335;

      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(qrX - 24, qrY - 24, qrSize + 48, qrSize + 48, 28);
      ctx.fill();
      ctx.stroke();

      ctx.drawImage(img, qrX, qrY, qrSize, qrSize);

      // Scan prompt footer
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 32px sans-serif';
      ctx.fillText('Scan for Live Wait Times, Wi-Fi & Staff', width / 2, 965);

      ctx.fillStyle = '#64748B';
      ctx.font = '500 22px monospace';
      ctx.fillText(`/spot/${businessId}`, width / 2, 1020);

      const link = document.createElement('a');
      link.download = `qspot-card-${businessId}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    };
    img.src = qrDataUrl;
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
      {/* Printable QR Card */}
      <div className="lg:col-span-6">
        <div className="print-only-card mx-auto max-w-sm rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p className="text-xs font-semibold tracking-wider text-amber-700">
            QSPOT LIVE STOREFRONT
          </p>
          <h3 className="mt-2 font-display text-2xl font-bold text-slate-900">
            {businessName}
          </h3>
          <p className="mt-1 text-sm text-slate-500">{category}</p>

          <div className="my-6 inline-flex items-center justify-center rounded-2xl border-2 border-slate-900 bg-white p-4">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR code for ${businessName}`}
                className="h-52 w-52 object-contain"
              />
            ) : (
              <div className="flex h-52 w-52 items-center justify-center text-xs text-slate-400">
                Generating QR...
              </div>
            )}
          </div>

          <p className="font-display text-base font-semibold text-slate-900">
            Scan for Live Wait Times, Wi-Fi &amp; Specials
          </p>
          {tagline && (
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{tagline}</p>
          )}
          <p className="mt-4 font-mono text-xs text-slate-400 break-all">
            /spot/{businessId}
          </p>
        </div>
      </div>

      {/* Controls & Distribution Tools */}
      <div className="lg:col-span-6 space-y-5 no-print">
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <h4 className="font-display text-base font-semibold text-slate-900">
            Countertop &amp; Window Display Actions
          </h4>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Download a high-resolution PNG card for table tents or print directly onto standard 4×6 cardstock.
          </p>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleDownloadCard}
              disabled={!qrDataUrl}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Download QR Card (PNG)</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>Print Card</span>
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <h4 className="font-display text-base font-semibold text-slate-900">
            Direct Storefront Link
          </h4>
          <div className="mt-3 flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={liveUrl}
              aria-label="Live storefront URL"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs text-slate-700"
            />
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              {copiedUrl ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenStorefront}
            className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-amber-700 hover:text-amber-800 cursor-pointer"
          >
            <span>Preview Live Customer View</span>
            <ExternalLink className="h-4 w-4" />
          </button>
        </div>
      </div>

      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
    </div>
  );
};
