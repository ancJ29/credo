import { Group, Stack, Text, Title } from '@mantine/core';
import type { CSSProperties } from 'react';
import { TOKENS, TYPE, WEIGHTS } from '../../design-system/tokens';
import { BrandName } from '../atoms/BrandName';
import { LogoTile } from '../atoms/LogoTile';

// The texts of the band that changed and are not saved yet.
export type ChangedTexts = { name?: boolean; description?: boolean };

// The dashed outline of a text that changed and is not saved yet.
const OUTLINE: CSSProperties = {
  outline: '2px dashed var(--credo-brand-text)',
  outlineOffset: 2,
  borderRadius: 'var(--mantine-radius-sm)',
};

/** The company logo tile beside its name as the first heading, formatted where a formatted name is given, with a short description in a caption under the name, bold and centred on the brand palest shade, a brand-1 line beneath; where the name or the description is marked changed, that text is outlined with a dashed line. */
export function BrandBand({
  name,
  logo,
  drawn,
  formatted,
  description,
  changed,
}: {
  name: string;
  logo?: string;
  drawn?: string;
  formatted?: string;
  description?: string;
  changed?: ChangedTexts;
}) {
  const title = (
    <Title
      order={1}
      size="md"
      lh="md"
      fw={WEIGHTS.title}
      data-changed={changed?.name ? 'true' : undefined}
      style={changed?.name ? OUTLINE : undefined}
    >
      <BrandName name={name} formatted={formatted} />
    </Title>
  );
  return (
    <Group
      justify="center"
      gap="md"
      style={{
        padding: TOKENS.doorPadding,
        background: 'var(--credo-brand-tint)',
        borderBottom: '1px solid var(--credo-brand-tint-strong)',
      }}
    >
      <LogoTile logo={logo} drawn={drawn} alt={name} />
      {description ? (
        <Stack gap={0}>
          {title}
          <Text
            {...TYPE.caption}
            data-changed={changed?.description ? 'true' : undefined}
            style={changed?.description ? OUTLINE : undefined}
          >
            {description}
          </Text>
        </Stack>
      ) : (
        title
      )}
    </Group>
  );
}
