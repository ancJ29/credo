import { Box, Paper } from '@mantine/core';
import type { ReactNode } from 'react';
import { TOKENS } from '../../design-system/tokens';
import { BrandBand, type ChangedTexts } from '../molecules/BrandBand';

/** A door's card: a bar in the brand's gradient across its top, the company's band with its formatted name and description where given, then what it holds. */
export function DoorCard({
  name,
  logo,
  drawn,
  formatted,
  description,
  changed,
  children,
}: {
  name: string;
  logo?: string;
  drawn?: string;
  formatted?: string;
  description?: string;
  changed?: ChangedTexts;
  children: ReactNode;
}) {
  return (
    <Paper
      shadow="xl"
      radius="md"
      style={{ overflow: 'hidden', border: '1px solid var(--credo-border-strong)' }}
    >
      <Box data-bar style={{ height: TOKENS.doorBar, background: TOKENS.doorBarGradient }} />
      <BrandBand
        name={name}
        logo={logo}
        drawn={drawn}
        formatted={formatted}
        description={description}
        changed={changed}
      />
      <Box style={{ padding: TOKENS.doorBody }}>{children}</Box>
    </Paper>
  );
}
