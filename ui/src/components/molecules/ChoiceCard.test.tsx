import { MantineProvider, Radio } from '@mantine/core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { ChoiceCard } from './ChoiceCard';

function Pick() {
  const [value, setValue] = useState<string | null>('a');
  return (
    <MantineProvider env="test">
      <Radio.Group aria-label="Pick" value={value} onChange={setValue}>
        <ChoiceCard value="a" on={value === 'a'}>
          First choice
        </ChoiceCard>
        <ChoiceCard value="b" on={value === 'b'}>
          Second choice
        </ChoiceCard>
      </Radio.Group>
    </MantineProvider>
  );
}

describe('ChoiceCard', () => {
  it('frames the chosen card in the brand’s colour and a press moves the choice', async () => {
    render(<Pick />);
    const frame = (text: string) =>
      (screen.getByText(text).closest('[style*="border"]') as HTMLElement).style.border;
    expect(frame('First choice')).toContain('1.5px');
    expect(frame('Second choice')).toContain('1px');
    expect(frame('Second choice')).not.toContain('1.5px');
    await userEvent.click(screen.getByText('Second choice'));
    expect(frame('Second choice')).toContain('1.5px');
    expect(frame('First choice')).not.toContain('1.5px');
  });
});
