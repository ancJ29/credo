import type { Language } from '@credo/shared';
import { TOKENS } from '../../design-system/tokens';

const { vietnam, britain } = TOKENS.flag;

// Each language's flag, drawn on a 30 by 20 board: Vietnam's for Vietnamese, the United Kingdom's for English.
function Art({ language }: { language: Language }) {
  if (language === 'vi') {
    return (
      <>
        <rect width="30" height="20" fill={vietnam.field} />
        <path
          d="M15.00 4.70L16.35 8.85L20.71 8.85L17.18 11.41L18.53 15.55L15.00 12.99L11.47 15.55L12.82 11.41L9.29 8.85L13.65 8.85z"
          fill={vietnam.star}
        />
      </>
    );
  }
  return (
    <>
      <rect width="30" height="20" fill={britain.field} />
      <path d="M0 0l30 20M30 0L0 20" stroke={britain.white} strokeWidth="4" />
      <path d="M0 0l30 20M30 0L0 20" stroke={britain.red} strokeWidth="1.6" />
      <path d="M15 0v20M0 10h30" stroke={britain.white} strokeWidth="6.5" />
      <path d="M15 0v20M0 10h30" stroke={britain.red} strokeWidth="3.6" />
    </>
  );
}

/** A language's flag as a small picture, Vietnam's for Vietnamese and the United Kingdom's for English, named by the language's own name for a screen reader. */
export function LanguageFlag({ language, name }: { language: Language; name: string }) {
  return (
    <svg
      role="img"
      aria-label={name}
      width={TOKENS.flag.width}
      height={TOKENS.flag.height}
      viewBox="0 0 30 20"
      style={{
        borderRadius: TOKENS.flag.corner,
        boxShadow: `0 0 0 1px ${TOKENS.flag.edge}`,
        flex: 'none',
      }}
    >
      <Art language={language} />
    </svg>
  );
}
