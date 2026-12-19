import { QRCodeSVG } from "qrcode.react";
import { useI18n } from "@/lib/i18n";
import { getScanToTextCopy } from "@/lib/i18n-content";
import { SITE, smsStartHref } from "@/lib/vouch-data";

export function ScanToText({ title, className = "" }: { title?: string; className?: string }) {
  const { locale } = useI18n();
  const copy = getScanToTextCopy(locale);

  return (
    <div
      className={`flex items-center gap-4 rounded-3xl border bg-card p-4 shadow-soft ${className}`}
    >
      <div className="shrink-0 rounded-xl bg-white p-2">
        <QRCodeSVG
          value={smsStartHref()}
          size={96}
          aria-label={`QR code to text START to ${SITE.linqNumberDisplay}`}
        />
      </div>
      <div className="min-w-0">
        <p className="font-semibold">{title ?? copy.title}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {copy.bodyPrefix}{" "}
          <span className="font-medium text-foreground">{SITE.linqNumberDisplay}</span>
          {copy.bodySuffix}
        </p>
      </div>
    </div>
  );
}
