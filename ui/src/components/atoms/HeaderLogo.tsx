import { useState } from 'react';
import { TOKENS } from '../../design-system/tokens';

/** The mark at the start of the header, in the 36-pixel square: on the coloured header the logo for the coloured header bare, else the one logo on a white tile; on the white header the logo; the drawn logo (the maker’s letter) where none applies or the picture fails to load. */
export function HeaderLogo({
  logo,
  logoOnColour,
  drawn,
  white,
}: {
  logo?: string;
  logoOnColour?: string;
  drawn?: { logo: string; onColour: string };
  white: boolean;
}) {
  const [failed, setFailed] = useState<string[]>([]);
  const chosen = white ? logo : (logoOnColour ?? logo);
  const stood = chosen === undefined || failed.includes(chosen);
  const shown = stood ? (white ? drawn?.logo : drawn?.onColour) : chosen;
  if (shown === undefined || failed.includes(shown)) return null;
  const tile = !stood && !white && logoOnColour === undefined;
  const { size, inset, radius } = TOKENS.headerLogo;
  return (
    <img
      src={shown}
      alt=""
      onError={() => setFailed([...failed, shown])}
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        objectFit: 'contain',
        ...(tile
          ? {
              boxSizing: 'border-box',
              padding: inset,
              borderRadius: radius,
              backgroundColor: TOKENS.headerLogo.tile,
            }
          : {}),
      }}
    />
  );
}
