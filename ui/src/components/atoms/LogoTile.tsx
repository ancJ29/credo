import { useState } from 'react';
import { TOKENS } from '../../design-system/tokens';

/** A company's logo in a small tile with a pale brand line; with no logo, or one that fails to load, the drawn one where given, else nothing. */
export function LogoTile({ logo, drawn, alt }: { logo?: string; drawn?: string; alt: string }) {
  const [failed, setFailed] = useState<string[]>([]);
  const shown = logo === undefined || failed.includes(logo) ? drawn : logo;
  if (shown === undefined || failed.includes(shown)) return null;
  return (
    <img
      src={shown}
      alt={alt}
      onError={() => setFailed([...failed, shown])}
      style={{
        width: TOKENS.logoTile.size,
        height: TOKENS.logoTile.size,
        borderRadius: TOKENS.logoTile.radius,
        border: '1px solid var(--credo-brand-line)',
        objectFit: 'contain',
      }}
    />
  );
}
