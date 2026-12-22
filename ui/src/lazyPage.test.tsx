import { render, screen } from '@testing-library/react';
import { Suspense } from 'react';
import { describe, expect, it } from 'vitest';
import { openApp } from '../tests/open';
import { PageState } from './components/organisms/PageState';
import { BEFORE_CONFIG } from './brand';
import { Providers } from './frame/Providers';
import { DICTIONARIES } from './i18n';
import { lazyPage } from './lazyPage';

const words = DICTIONARIES.en;

describe('The pages loaded when opened', () => {
  it('a page is drawn under the app’s own loading part until its code has come, then as it is', async () => {
    type Loaded = { Page: () => string };
    let arrive: (loaded: Loaded) => void = () => undefined;
    const Page = lazyPage(() => new Promise<Loaded>((resolve) => (arrive = resolve)), 'Page');
    render(
      <Providers colour={BEFORE_CONFIG.colour} language="en" test>
        <Suspense fallback={<PageState state="loading" />}>
          <Page />
        </Suspense>
      </Providers>,
    );

    expect(await screen.findByLabelText(words.common.loading)).toBeTruthy();
    arrive({ Page: () => 'the page' });
    expect(await screen.findByText('the page')).toBeTruthy();
    expect(screen.queryByLabelText(words.common.loading)).toBeNull();
  });

  it('the operator’s console opens a page of its own', async () => {
    openApp('/operator/services', { operator: true, language: 'en' });

    expect(await screen.findByRole('heading', { level: 2, name: words.nav.services })).toBeTruthy();
  });

  it('Settings opens its page', async () => {
    openApp('/settings', { language: 'en' });

    expect(await screen.findByRole('heading', { name: words.settings.title })).toBeTruthy();
  });

  it('the staff’s import opens its page', async () => {
    openApp('/staff/import', { language: 'en' });

    expect(await screen.findByRole('button', { name: words.import.read })).toBeTruthy();
  });

  it('a list’s import opens its page', async () => {
    openApp('/customers/import', { language: 'en' });

    expect(await screen.findByRole('button', { name: words.import.read })).toBeTruthy();
  });
});
