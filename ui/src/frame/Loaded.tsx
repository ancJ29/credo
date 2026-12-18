import { PageState } from '../components/organisms/PageState';
import { useContext, type ReactNode } from 'react';
import { RecordRouteContext, useRecordPage } from '../recordPage';

type Props = {
  status: 'loading' | 'failed' | 'ready';
  onRetry: () => void;
  children: ReactNode;
};

/** A page's data is one state: loading, failed with a way to retry, or ready. Where the route is a record's, its loader is drawn as the record page is (a phone's bars left out), so the bars do not come and go as the page reads; a failed state keeps them, its way out. */
export function Loaded({ status, onRetry, children }: Props) {
  useRecordPage(useContext(RecordRouteContext) && status === 'loading');
  if (status === 'ready') return children;
  return <PageState state={status} onRetry={onRetry} />;
}
