import { Text, ThemeIcon } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import type { MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Tag } from '../components/atoms/Tag';
import { TONES, TYPE, WEIGHTS } from '../design-system/tokens';
import { type GroupId, ICONS, isSaved, SECTIONS } from '../settingsGroups';
import classes from './settings.module.css';

/** The list of the settings' groups under two headings: a row a group, with its icon, its name, a line under it (what is set now, or "Coming"), a dot while it holds unsaved changes, and on a phone an arrow. A row is a link to its group; the page may stop the click to ask first. */
export function SettingsGroupList({
  current,
  dirty,
  summaries,
  onOpen,
}: {
  /** The group open beside the list, if any. */
  current: GroupId | null;
  /** The groups with unsaved changes. */
  dirty: readonly GroupId[];
  /** What each saved group holds now, in one line. */
  summaries: Partial<Record<GroupId, string>>;
  onOpen: (group: GroupId, event: MouseEvent) => void;
}) {
  const { t } = useTranslation();
  return (
    <nav aria-label={t('settings.title')} className={classes.rail}>
      {SECTIONS.map((section) => (
        <div key={section.word}>
          <Text {...TYPE.fieldLabel} px="sm" pt="sm" pb={4}>
            {t(section.word)}
          </Text>
          {section.groups.map((id) => {
            const Icon = ICONS[id];
            const name = t(`settings.group.${id}.name`);
            return (
              <Link
                key={id}
                to={`/settings/${id}`}
                className={classes.row}
                aria-current={id === current ? 'true' : undefined}
                onClick={(event) => onOpen(id, event)}
              >
                <Icon size={20} stroke={1.6} aria-hidden />
                <span className={classes.words}>
                  <Text fw={id === current ? WEIGHTS.title : WEIGHTS.label}>{name}</Text>
                  {isSaved(id) && (
                    <Text {...TYPE.caption} className={classes.summary}>
                      {summaries[id]}
                    </Text>
                  )}
                </span>
                {!isSaved(id) && <Tag meaning="warning">{t('settings.coming')}</Tag>}
                {dirty.includes(id) && (
                  <ThemeIcon
                    size={8}
                    radius="xl"
                    color={TONES.warning}
                    role="img"
                    aria-label={t('settings.dirty', { group: name })}
                  >
                    {null}
                  </ThemeIcon>
                )}
                <IconChevronRight size={16} className={classes.go} aria-hidden />
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
