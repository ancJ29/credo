import { avatarLetters, type Language, type TenantConfig } from '@credo/shared';
import {
  ActionIcon,
  AppShell,
  Badge,
  Group,
  Menu,
  Text,
  Title,
  UnstyledButton,
} from '@mantine/core';
import {
  IconChevronDown,
  IconFingerprint,
  IconLayoutGridAdd,
  IconKey,
  IconMenu2,
  IconX,
} from '@tabler/icons-react';
import { createContext, Fragment, type ReactNode, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import type { Brand } from '../brand';
import type { Drawn } from '../logoSet';
import { BrandName } from '../components/atoms/BrandName';
import { FrameVersion } from '../parts/FrameVersion';
import { HeaderLogo } from '../components/atoms/HeaderLogo';
import { LanguageFlag } from '../components/atoms/LanguageFlag';
import classes from './frame.module.css';
import looks from './frameLook.module.css';
import { LANGUAGE_NAMES } from '../i18n';
import { languageChoices } from '../languageChoices';
import { usePhone } from '../usePhone';
import { FootingContext } from '../footing';
import { RecordPageContext } from '../recordPage';
import { asTextSize, textSizeChoices, useTextSize } from '../textSize';
import { TextSizeChoice } from '../components/atoms/TextSizeChoice';
import { useMatches } from '../useMatches';
import { useIconSizes } from '../iconSizes';
import { useTextScale } from '../textScale';
import { MenuSheet } from '../components/organisms/MenuSheet';
import { type MenuPage, PAGES } from '../nav';
import { HEADER_GROUND, MENU_GRADIENT } from '../design-system/appTheme';
import {
  PHONE_ICON_SIZES,
  PRESS,
  PRESS_QUERY,
  TABLET_QUERY,
  WEIGHTS,
} from '../design-system/tokens';

/** How many pages the phone's bar holds before More. */
const BAR_PAGES = 3;

/** The pages the phone's bar holds before More: the first three, and the home page too where the menu starts with it (the client's), so it is the bar's first tab and the three of work stay: five tabs with More, wide enough for each word at its size, the fourth page and the rest being rows of the More page. */
export const barOf = <Page extends { id: string }>(pages: readonly Page[]) =>
  pages.slice(0, BAR_PAGES + (pages[0]?.id === 'home' ? 1 : 0));

/** A link of the user's own in the user's menu and in More: a page of the app (`to`), or another site (`href`, opened in a new tab). */
type FrameLink = { label: string; icon?: MenuPage['icon']; to?: string; href?: string };

/** What the frame knows for the More page, drawn inside it: the person's pages, their own links
 * (the password, the console's passkeys) and the way to sign out. */
export type FrameParts = {
  pages: readonly MenuPage[];
  links: readonly FrameLink[];
  /** The languages the company offers, and the act of a chosen one: the More page's row. */
  languages: readonly Language[];
  onLanguage: (language: Language) => void;
  onSignOut: () => void;
  /** Where the More page is: the client's own, or the operator's under `/operator`. */
  morePath: string;
  /** Where the app is now (the router's path), for a page to tell which row of the More page opened it; the gallery draws no frame and so has none. */
  pathname: string;
  /** The commit the app was built from: More says the version at its foot. */
  build?: string;
};
export const FrameContext = createContext<FrameParts | null>(null);

/** How the company wants its frame drawn: each switch off until its root turns it on. */
export type Look = Pick<TenantConfig, 'whiteHeader' | 'whiteMenu' | 'menuIcons'>;

type Props = {
  brand: Brand;
  /** The company's frame switches; the console passes none, so all stay off. */
  look?: Look;
  user: string;
  /** The languages the company offers. */
  languages: readonly Language[];
  onLanguage: (language: Language) => void;
  onSignOut: () => void;
  /** Starts with the user's menu open, for a mock of it. */
  userMenuOpen?: boolean;
  /** Starts with the language menu open, for a mock of it. */
  languageMenuOpen?: boolean;
  /** Where a person changes their own password; the user's menu lists it only when this is set. */
  passwordPath?: string;
  /** Where a person adds their own passkey; the user's menu lists it, after the password, only when this is set. */
  passkeyPath?: string;
  /** The pages this person's menu lists; every page, for a mock of the whole menu. */
  pages?: readonly MenuPage[];
  /** A word beside the brand, which says whose door this is; a client's app passes none. */
  badge?: string;
  /** Pages of the user's own, listed in the user's menu above sign-out; a client's app has none. */
  menuLinks?: readonly FrameLink[];
  /** The commit the app was built from: the user's menu and More say the version at their foot. */
  build?: string;
  /** The address of the page the phone's More opens. */
  morePath?: string;
  /** Whether the PC's side menu shows at first, as the device kept it; it shows when not said. A tablet starts it closed whatever the device kept. */
  shown?: boolean;
  /** Told when a person hides or shows the side menu, so the device can keep it. */
  onShown?: (shown: boolean) => void;
  children: ReactNode;
};

/** A frame class of the bar, with its twin from the look's file after it when the header is white. */
const headerClass = (white: boolean, base: string | undefined, twin: string) =>
  [base, white ? looks[twin] : undefined].filter(Boolean).join(' ');

/** The bar's look: its classes, `data-white` and flat ground, as the header and the settings preview draw it. */
export const headerLook = (white: boolean) => ({
  className: headerClass(white, classes.header, 'header'),
  'data-white': white ? ('true' as const) : undefined,
  style: white ? undefined : { background: HEADER_GROUND, color: 'var(--credo-on-header)' },
});

/** The header's brand: the company's logo, or the drawn logo where none applies, and its name as the first heading, the formatted name where given, its colours showing only on the white header; the logos are addresses. */
export function HeaderBrand({
  name,
  formatted,
  logo,
  logoOnColour,
  drawn,
  white,
}: {
  name: string;
  formatted?: string;
  logo?: string;
  logoOnColour?: string;
  drawn?: Drawn;
  white: boolean;
}) {
  return (
    <Group gap="sm" wrap="nowrap" className={headerClass(white, classes.brand, 'brand')}>
      <HeaderLogo logo={logo} logoOnColour={logoOnColour} drawn={drawn} white={white} />
      <Title
        order={1}
        size="h4"
        fw={WEIGHTS.emphasis}
        c={white ? undefined : 'inherit'}
        className={white ? looks.brandName : undefined}
      >
        <BrandName name={name} formatted={formatted} colours={white} />
      </Title>
    </Group>
  );
}

// The word under a page's icon in the phone's bar: a short one, since the page's own name may not fit under it.
/** The phone's bottom bar: its own 32 px (the words and the gaps, which keep their size) plus the icon box, 32 px at the normal text size and grown by `--credo-scale`, and the safe area under it, added here once: the footer's own height and the page's foot reserve are this one length. */
const BAR_HEIGHT = 'calc(32px + 32px * var(--credo-scale, 1) + env(safe-area-inset-bottom))';

const SHORT = {
  'nav.home': 'nav.short.home',
  'nav.myDeliveries': 'nav.short.myDeliveries',
  'nav.orders': 'nav.short.orders',
  'nav.deliveries': 'nav.short.deliveries',
  'nav.staff': 'nav.short.staff',
  'nav.customers': 'nav.short.customers',
  'nav.products': 'nav.short.products',
  'nav.settings': 'nav.short.settings',
  'nav.clients': 'nav.short.clients',
  'nav.operators': 'nav.short.operators',
  'nav.services': 'nav.short.services',
  'nav.usage': 'nav.short.usage',
  'nav.activity': 'nav.short.activity',
} as const;

/** The signed-in frame, in the old app's layout: the coloured header (the company's name beside its
 * logo, the drawn one where none is uploaded, the language, the user) over a coloured side menu on a PC that a button hides, and
 * a bar of the first three pages and More on a phone; and a page. */
export function Shell({
  brand,
  look,
  user,
  languages,
  onLanguage,
  onSignOut,
  userMenuOpen,
  languageMenuOpen,
  passwordPath,
  passkeyPath,
  pages = PAGES,
  badge,
  menuLinks = [],
  build,
  morePath = '/more',
  shown: shownAtFirst = true,
  onShown,
  children,
}: Props) {
  const { t, i18n } = useTranslation();
  const current = i18n.language as Language;
  // A tablet is not a squeezed PC: below 1200 the side menu starts closed on every load, the device's keeping aside, and a person's own choice holds for the visit alone.
  const tablet = useMatches(null, TABLET_QUERY);
  const [onATablet] = useState(tablet);
  const [shown, setShown] = useState(shownAtFirst && !onATablet);
  const { pathname } = useLocation();
  const open = (path: string) => pathname === path || pathname.startsWith(`${path}/`);
  const barPages = barOf(pages);
  const links: FrameLink[] = [
    ...(passwordPath === undefined
      ? []
      : [{ to: passwordPath, label: t('user.password'), icon: IconKey }]),
    ...(passkeyPath === undefined
      ? []
      : [{ to: passkeyPath, label: t('user.passkey'), icon: IconFingerprint }]),
    ...menuLinks,
  ];
  /** Set only when on, so the markup of a frame with all three off is the one it always was. */
  const whiteHeader = look?.whiteHeader ? 'true' : undefined;
  const whiteMenu = look?.whiteMenu ? 'true' : undefined;
  const strip = !shown && look?.menuIcons ? 'true' : undefined;
  /** A frame class, with its twin from the look's file after it when the switch is on. */
  const twin = (on: boolean | undefined, base: string | undefined, white: string | undefined) =>
    [base, on ? white : undefined].filter(Boolean).join(' ');
  const head = (base: string | undefined, white: string) => twin(!!whiteHeader, base, looks[white]);
  const side = (base: string | undefined, white: string) => twin(!!whiteMenu, base, looks[white]);
  const phone = usePhone();
  const icons = useIconSizes();
  // The bottom bar's icons: the phone's step grown by the text size's scale.
  const tabIcon = Math.round(PHONE_ICON_SIZES.tab * useTextScale());
  const [textSize, setTextSize] = useTextSize();
  const press = useMatches(null, PRESS_QUERY);
  const [sheetOpen, setSheetOpen] = useState(!!userMenuOpen);
  // A page that pins a foot of its own tells the frame while it is drawn, and a phone's bar is left out under it for as long.
  const [feet, setFeet] = useState(0);
  const lend = useCallback(() => {
    setFeet((held) => held + 1);
    return () => setFeet((held) => held - 1);
  }, []);
  const ownFoot = feet > 0;
  // A record's page on a phone draws its own dock: the app bar and the bottom bar are left out under it for as long.
  const [records, setRecords] = useState(0);
  const lendRecord = useCallback(() => {
    setRecords((held) => held + 1);
    return () => setRecords((held) => held - 1);
  }, []);
  const bare = phone && records > 0;
  // A phone's header holds the mark alone: a long name would push the brand out.
  const userMark = (
    <>
      {/* The person's one letter on the company's tint, in the colour that reads on it (the stylesheet's). */}
      <span className={head(classes.avatar, 'avatar')} aria-hidden>
        {avatarLetters(user)}
      </span>
      <Text span inherit fw={WEIGHTS.emphasis} visibleFrom="sm">
        {user}
      </Text>
      <IconChevronDown size={icons.inline} />
    </>
  );
  const toggle = () => {
    setShown(!shown);
    if (!onATablet) onShown?.(!shown);
  };

  return (
    <AppShell
      header={{ height: bare ? 0 : 56 }}
      navbar={{
        width: strip ? 60 : 250,
        breakpoint: 'sm',
        collapsed: { mobile: true, desktop: !shown && !strip },
      }}
      footer={{ height: ownFoot || bare ? 0 : { base: BAR_HEIGHT, sm: 0 } }}
      padding="md"
    >
      {!bare && (
        <AppShell.Header {...headerLook(!!whiteHeader)}>
          <Group h="100%" px="md" justify="space-between" wrap="nowrap">
            <Group wrap="nowrap" gap="sm">
              <HeaderBrand
                name={brand.name}
                formatted={brand.formattedName}
                logo={brand.logo ?? undefined}
                logoOnColour={brand.logoOnColour ?? undefined}
                drawn={brand.drawn}
                white={!!whiteHeader}
              />
              {badge && (
                <Badge variant="filled" className={head(classes.badge, 'badge')}>
                  {badge}
                </Badge>
              )}
              <ActionIcon
                variant="transparent"
                c="inherit"
                className={head(classes.button, 'button')}
                visibleFrom="sm"
                aria-label={t(shown ? 'nav.hideMenu' : 'nav.showMenu')}
                aria-expanded={shown}
                onClick={toggle}
              >
                {shown ? <IconX size={18} /> : <IconMenu2 size={18} />}
              </ActionIcon>
            </Group>
            <Group wrap="nowrap" gap="xs">
              {languages.length > 1 && (
                <Menu
                  position="bottom-end"
                  withinPortal={false}
                  defaultOpened={languageMenuOpen}
                  classNames={{ dropdown: classes.dropdown }}
                >
                  <Menu.Target>
                    <UnstyledButton
                      className={head(classes.button, 'button')}
                      visibleFrom="sm"
                      aria-label={t('user.language')}
                      title={LANGUAGE_NAMES[current]}
                      // A press of 44 px below 1200 (rule 26).
                      style={press ? { height: PRESS, minWidth: PRESS } : undefined}
                    >
                      <LanguageFlag language={current} name={LANGUAGE_NAMES[current]} />
                    </UnstyledButton>
                  </Menu.Target>
                  <Menu.Dropdown>
                    <Menu.Label>{t('user.language')}</Menu.Label>
                    {languageChoices(languages).map(({ value, label, lead }) => (
                      <Menu.Item
                        key={value}
                        aria-current={current === value}
                        fw={current === value ? WEIGHTS.emphasis : undefined}
                        leftSection={
                          <span aria-hidden style={{ display: 'flex' }}>
                            {lead}
                          </span>
                        }
                        onClick={() => onLanguage(value)}
                      >
                        {label}
                      </Menu.Item>
                    ))}
                  </Menu.Dropdown>
                </Menu>
              )}
              {phone ? (
                <UnstyledButton
                  className={head(classes.user, 'user')}
                  aria-label={user}
                  aria-haspopup="dialog"
                  onClick={() => setSheetOpen(true)}
                >
                  {userMark}
                </UnstyledButton>
              ) : (
                <Menu
                  position="bottom-end"
                  withinPortal={false}
                  defaultOpened={userMenuOpen}
                  classNames={{ dropdown: classes.dropdown }}
                >
                  <Menu.Target>
                    <UnstyledButton className={head(classes.user, 'user')} aria-label={user}>
                      {userMark}
                    </UnstyledButton>
                  </Menu.Target>
                  <Menu.Dropdown>
                    {links.map((link) =>
                      link.to !== undefined ? (
                        <Menu.Item key={link.to} component={Link} to={link.to}>
                          {link.label}
                        </Menu.Item>
                      ) : (
                        <Menu.Item
                          key={link.href}
                          component="a"
                          href={link.href}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {link.label}
                        </Menu.Item>
                      ),
                    )}
                    <Menu.Item onClick={onSignOut}>{t('user.signOut')}</Menu.Item>
                    {build !== undefined && (
                      <>
                        <Menu.Divider />
                        <FrameVersion build={build} />
                      </>
                    )}
                  </Menu.Dropdown>
                </Menu>
              )}
            </Group>
          </Group>
        </AppShell.Header>
      )}
      {/* Outside the header, which would put its white text and its layer over the sheet. */}
      {phone && (
        <MenuSheet
          opened={sheetOpen}
          onClose={() => setSheetOpen(false)}
          title={user}
          acts={[
            ...links.flatMap(({ to, label }) => (to === undefined ? [] : [{ to, label }])),
            { label: t('user.signOut'), onClick: onSignOut },
          ]}
          above={
            <TextSizeChoice
              label={t('user.textSize')}
              value={textSize}
              data={textSizeChoices({
                normal: t('user.textSizes.normal'),
                large: t('user.textSizes.large'),
                larger: t('user.textSizes.larger'),
              })}
              onChange={(value) => setTextSize(asTextSize(value))}
            />
          }
        />
      )}
      {(shown || strip) && (
        <AppShell.Navbar
          className={side(classes.menu, 'menu')}
          data-white={whiteMenu}
          data-strip={strip}
          style={
            whiteMenu ? undefined : { background: MENU_GRADIENT, color: 'var(--credo-on-menu)' }
          }
          visibleFrom="sm"
          aria-label={t('nav.menu')}
        >
          {pages.map(({ id, path, label, icon: Icon }, at) => (
            <Fragment key={id}>
              {id === 'settings' && at > 0 && (
                <div role="separator" className={side(classes.divider, 'divider')} />
              )}
              <Link
                to={path}
                className={
                  strip
                    ? `${side(classes.item, 'item')} ${looks.stripItem}`
                    : side(classes.item, 'item')
                }
                aria-label={strip ? t(label) : undefined}
                data-tip={strip ? t(label) : undefined}
                aria-current={open(path) ? 'page' : undefined}
              >
                <Icon size={strip ? 22 : 20} stroke={1.6} />
                {!strip && <span>{t(label)}</span>}
              </Link>
            </Fragment>
          ))}
        </AppShell.Navbar>
      )}
      <AppShell.Main>
        <FrameContext
          value={{ pages, links, languages, onLanguage, onSignOut, morePath, pathname, build }}
        >
          <FootingContext.Provider value={lend}>
            <RecordPageContext.Provider value={lendRecord}>{children}</RecordPageContext.Provider>
          </FootingContext.Provider>
        </FrameContext>
      </AppShell.Main>
      {!ownFoot && !bare && (
        <AppShell.Footer hiddenFrom="sm" style={{ borderTop: 'var(--credo-bar-line)' }}>
          <nav className={classes.bar} aria-label={t('nav.menu')}>
            {barPages.map(({ id, path, label, icon: Icon }) => (
              <Link
                key={id}
                to={path}
                className={classes.barLink}
                aria-label={t(label)}
                aria-current={open(path) ? 'page' : undefined}
              >
                <span className={classes.barIcon}>
                  <Icon size={tabIcon} stroke={1.8} />
                </span>
                <span className={classes.barWord}>{t(SHORT[label as keyof typeof SHORT])}</span>
              </Link>
            ))}
            <Link
              to={morePath}
              className={classes.barLink}
              aria-label={t('nav.more')}
              aria-current={barPages.some(({ path }) => open(path)) ? undefined : 'page'}
            >
              <span className={classes.barIcon}>
                <IconLayoutGridAdd size={tabIcon} stroke={1.8} />
              </span>
              <span className={classes.barWord}>{t('nav.more')}</span>
            </Link>
          </nav>
        </AppShell.Footer>
      )}
    </AppShell>
  );
}
