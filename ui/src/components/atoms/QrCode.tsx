import { QRCodeSVG } from 'qrcode.react';

// A scan mark: four corners round a line, in a data address so the drawn code carries it into a copied picture.
const SCAN_MARK =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M7 12h10"/></svg>',
  );

/** A QR code drawn as SVG in the browser: `value` is what a phone reads, `label` what a screen reader says. Given `mark`, a scan mark sits in its middle, over the modules it clears, and the error correction rises from M to H (30 % of the code may be lost) so a phone still reads it. Only the page that shows a sign-in link imports this, so no other page loads it. */
export function QrCode({ value, label, mark }: { value: string; label: string; mark?: boolean }) {
  return (
    <QRCodeSVG
      value={value}
      size={176}
      level={mark ? 'H' : 'M'}
      marginSize={2}
      role="img"
      aria-label={label}
      title={label}
      imageSettings={mark ? { src: SCAN_MARK, width: 44, height: 44, excavate: true } : undefined}
    />
  );
}
