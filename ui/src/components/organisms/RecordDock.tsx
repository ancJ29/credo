import { IconArrowLeft, IconHome } from '@tabler/icons-react';
import { Link, useInRouterContext } from 'react-router';
import { useIconSizes } from '../../iconSizes';
import { Tooltip } from '../atoms/Tooltip';
import classes from './RecordDock.module.css';

/** One place the dock leads to: where it is, its name for a reader of the screen and as a tip, and its icon. */
export type DockStop = { to: string; label: string; icon: typeof IconHome };

/** See its gallery entry. */
export function RecordDock({
  back,
  onBack,
  list,
  home,
}: {
  back: string;
  onBack: () => void;
  list: DockStop;
  home: DockStop;
}) {
  const icons = useIconSizes();
  // Inside the app's router a stop is a move within the app; the gallery draws it outside one, where it is a plain link.
  const inApp = useInRouterContext();
  const stop = ({ to, label, icon: Icon }: DockStop) => {
    const icon = <Icon size={icons.bar} aria-hidden />;
    return (
      <Tooltip label={label}>
        {inApp ? (
          <Link to={to} className={classes.press} aria-label={label}>
            {icon}
          </Link>
        ) : (
          <a href={to} className={classes.press} aria-label={label}>
            {icon}
          </a>
        )}
      </Tooltip>
    );
  };
  return (
    <div className={classes.dock} data-testid="record-dock">
      <Tooltip label={back}>
        <button type="button" className={classes.back} aria-label={back} onClick={onBack}>
          <IconArrowLeft size={icons.bar} aria-hidden />
        </button>
      </Tooltip>
      <div className={classes.pill}>
        {stop(list)}
        {stop(home)}
      </div>
    </div>
  );
}
