import { Component, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';
import { ActionButton } from '../components/atoms/ActionButton';
import { PageState } from '../components/organisms/PageState';

/** What is drawn in place of a screen that threw: a title, a sentence and a button that reads the
 * page again. */
function Crashed() {
  const { t } = useTranslation();
  return (
    <PageState
      state="empty"
      title={t('crash.title')}
      add={
        <ActionButton meaning="main" onClick={() => window.location.reload()}>
          {t('crash.reload')}
        </ActionButton>
      }
    >
      {t('crash.text')}
    </PageState>
  );
}

/** A class, as React has no hook for catching what a child throws while it draws. */
class Boundary extends Component<{ at: string; children: ReactNode }, { crashed: boolean }> {
  override state = { crashed: false };

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  // Another address is another screen: the page is tried again, so leaving the broken one by the
  // menu is possible. The children are never drawn afresh while nothing threw.
  override componentDidUpdate(before: { at: string }) {
    if (this.state.crashed && before.at !== this.props.at) this.setState({ crashed: false });
  }

  override render() {
    return this.state.crashed ? <Crashed /> : this.props.children;
  }
}

/** The routes of an app: an error while one of them draws is the one plain page above, never a white
 * screen. With `reloadOnly`, it is set for what sits above the routes (the shell, its menu): another
 * address does not try the broken part again, only its reload does. */
export function ErrorBoundary({
  children,
  reloadOnly = false,
}: {
  children: ReactNode;
  reloadOnly?: boolean;
}) {
  const pathname = useLocation().pathname;
  return <Boundary at={reloadOnly ? '' : pathname}>{children}</Boundary>;
}
