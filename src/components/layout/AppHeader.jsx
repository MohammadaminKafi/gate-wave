import { useState } from 'react';
import { NavLink, useNavigation } from 'react-router';
import { Button, Drawer, Link, Tooltip } from '@heroui/react';
import ThemeSwitch from './ThemeSwitch.jsx';
import { IconGitHub, IconLogo, IconMenu } from '../common/icons.jsx';
import { LINKS } from '../../config/course.js';
import { t } from '../../i18n/en.js';

const NAV = [
  { to: '/', label: t.nav.home, end: true },
  { to: '/simulate', label: t.nav.simulate },
  { to: '/samples', label: t.nav.samples },
  { to: '/help', label: t.nav.help },
];

const linkClass = ({ isActive }) =>
  [
    'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors outline-none',
    'focus-visible:ring-2 focus-visible:ring-focus',
    isActive ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-default hover:text-foreground',
  ].join(' ');

function NavLinks({ onNavigate, vertical = false }) {
  return (
    <ul className={vertical ? 'flex flex-col gap-1' : 'flex items-center gap-1'}>
      {NAV.map(({ to, label, end }) => (
        <li key={to}>
          <NavLink to={to} end={end} className={linkClass} onClick={onNavigate}>
            {label}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

export default function AppHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const navigation = useNavigation();
  const busy = navigation.state !== 'idle';

  return (
    <header className="sticky top-0 z-40 border-b border-separator bg-background/85 backdrop-blur">
      <div
        className={`h-0.5 bg-accent transition-opacity ${busy ? 'animate-pulse opacity-100' : 'opacity-0'}`}
        aria-hidden="true"
      />
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4">
        <NavLink
          to="/"
          className="flex items-center gap-2 rounded-lg font-semibold outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <span className="grid size-8 place-items-center rounded-lg bg-accent text-accent-foreground">
            <IconLogo className="size-5" />
          </span>
          <span className="text-base tracking-tight">{t.appName}</span>
        </NavLink>

        <nav aria-label={t.nav.main} className="ms-4 hidden md:block">
          <NavLinks />
        </nav>

        <div className="ms-auto flex items-center gap-2">
          <div className="hidden sm:block">
            <ThemeSwitch />
          </div>
          <Tooltip delay={300}>
            <Link
              href={LINKS.repo}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t.nav.repo}
              className="grid size-9 place-items-center rounded-lg text-muted no-underline hover:bg-default hover:text-foreground"
            >
              <IconGitHub className="size-5" />
            </Link>
            <Tooltip.Content>{t.nav.repo}</Tooltip.Content>
          </Tooltip>
          <Button
            isIconOnly
            variant="ghost"
            className="md:hidden"
            aria-label={t.nav.menu}
            onPress={() => setMenuOpen(true)}
          >
            <IconMenu className="size-5" />
          </Button>
        </div>
      </div>

      <Drawer.Backdrop isOpen={menuOpen} onOpenChange={setMenuOpen}>
        <Drawer.Content placement="right">
          <Drawer.Dialog aria-label={t.nav.main}>
            <Drawer.CloseTrigger aria-label={t.nav.closeMenu} />
            <Drawer.Header>
              <Drawer.Heading>{t.appName}</Drawer.Heading>
            </Drawer.Header>
            <Drawer.Body>
              <nav aria-label={t.nav.main}>
                <NavLinks vertical onNavigate={() => setMenuOpen(false)} />
              </nav>
              <div className="mt-6">
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">
                  {t.theme.label}
                </p>
                <ThemeSwitch size="md" />
              </div>
            </Drawer.Body>
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>
    </header>
  );
}
