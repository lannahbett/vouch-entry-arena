import { QRCodeSVG } from "qrcode.react";
import { SITE, smsStartHref } from "@/lib/vouch-data";

export function ScanToText({ title = "On a computer? Scan to text", className = "" }: { title?: string; className?: string }) {
  return (
    <div className={`flex items-center gap-4 rounded-3xl border bg-card p-4 shadow-soft ${className}`}>
      <div className="shrink-0 rounded-xl bg-white p-2">
        <QRCodeSVG value={smsStartHref()} size={96} aria-label={`QR code to text START to ${SITE.linqNumberDisplay}`} />
      </div>
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Point your phone camera here. Messages opens with START ready to send to{" "}
          <span className="font-medium text-foreground">{SITE.linqNumberDisplay}</span>.
        </p>
      </div>
    </div>
  );
}
