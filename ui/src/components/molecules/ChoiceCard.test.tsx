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
    // The chosen card's ground follows the company's colour, not a fixed pale blue.
    const ground = (text: string) =>
      (screen.getByText(text).closest('[style*="border"]') as HTMLElement).getAttribute('style');
    expect(ground('First choice')).toContain('var(--credo-brand-tint)');
    expect(ground('Second choice')).not.toContain('var(--credo-brand-tint)');
    await userEvent.click(screen.getByText('Second choice'));
    expect(frame('Second choice')).toContain('1.5px');
    expect(frame('First choice')).not.toContain('1.5px');
  });

  it('is one element of role radio holding its words as its first text, which the walk’s mask over the box figures reads', () => {
    const { container } = render(<Pick />);
    const cards = Array.from(container.querySelectorAll('[role="radio"]'));
    expect(cards.map((card) => card.textContent)).toEqual(['First choice', 'Second choice']);
    expect(container.querySelector('.mantine-Radio-label')).toBeNull();
  });

  it('is drawn as before without disabled, and a disabled card cannot be picked', () => {
    render(<Pick />);
    expect(screen.getByRole('radio', { name: 'Second choice' })).toHaveProperty('disabled', false);
    render(
      <MantineProvider env="test">
        <Radio.Group aria-label="Off" value="a" onChange={() => undefined}>
          <ChoiceCard value="z" on={false} disabled>
            Not offered
          </ChoiceCard>
        </Radio.Group>
      </MantineProvider>,
    );
    expect(screen.getByRole('radio', { name: 'Not offered' })).toHaveProperty('disabled', true);
  });

  it('draws its words at 14 px given small, and at 16 px left out', () => {
    render(
      <MantineProvider env="test">
        <Radio.Group aria-label="Sizes" value="a" onChange={() => undefined}>
          <ChoiceCard value="a" on small>
            Short line
          </ChoiceCard>
          <ChoiceCard value="b" on={false}>
            Long line
          </ChoiceCard>
        </Radio.Group>
      </MantineProvider>,
    );
    const size = (text: string) => screen.getByText(text).getAttribute('style');
    expect(size('Short line')).toContain('--mantine-font-size-sm');
    expect(size('Long line')).toContain('--mantine-font-size-md');
  });
});
