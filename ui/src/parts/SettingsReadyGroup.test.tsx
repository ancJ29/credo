import { NO_PICTURES, type TenantConfig } from '@credo/shared';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { Settings } from './Settings';

/** A third ready group stands in the list, in the place of Staff: a page, a summary, a swatch and a check of its own. */
vi.mock('../settingsGroups', async (original) => {
  const real = await original<typeof import('../settingsGroups')>();
  const double = {
    id: 'staff',
    section: 'people',
    icon: real.GROUPS[2].icon,
    status: 'ready',
    page: () => <p>the double's own page</p>,
    fields: ['description'],
    summary: () => 'the double’s summary',
    swatch: () => '#123456',
    problem: () => 'settings.nameRequired',
  };
  const groups = real.GROUPS.map((group) => (group.id === 'staff' ? double : group));
  // the landing reads the list through `openGroups`, which keeps the real list: no one is signed in here, so the ready groups
  return {
    ...real,
    GROUPS: groups,
    openGroups: () => groups.filter((group) => group.status === 'ready'),
  };
});

const words = DICTIONARIES.en.settings;
const config: TenantConfig = {
  name: 'Minh Phát',
  colour: '#2f7d6d',
  whiteHeader: false,
  whiteMenu: false,
  menuIcons: false,
  languages: ['vi', 'en'],
  defaultLanguage: 'vi',
  formattedName: '',
  description: '',
};
const props: Parameters<typeof Settings>[0] = {
  status: 'ready',
  group: 'staff',
  config,
  outcome: null,
  saving: false,
  onSave: vi.fn(),
  onRetry: vi.fn(),
  onReload: vi.fn(),
  pictures: NO_PICTURES,
  onPicture: vi.fn(),
  pictureOutcome: null,
};

describe('a ready group the page does not know by name', () => {
  it('draws its own page and its own check, never the Languages or the Branding page', () => {
    draw(<Settings {...props} typed={{ ...config, description: 'typed' }} />);

    expect(screen.getByText("the double's own page")).toBeTruthy();
    expect(screen.queryByText(words.defaultLanguage)).toBeNull();
    expect(screen.queryByLabelText(new RegExp(words.name))).toBeNull();
    expect(screen.getByText(words.nameRequired)).toBeTruthy();
  });

  it('draws its card with its own summary and swatch on the landing', () => {
    const { container } = draw(<Settings {...props} group={null} />);

    expect(screen.getByText('the double’s summary')).toBeTruthy();
    expect(container.querySelector('[style*="rgb(18, 52, 86)"]')).not.toBeNull();
  });
});
