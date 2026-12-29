import { useEffect, useState } from 'react';
import { useI18n, type MessageKey } from '../i18n';
import { AccountNav } from './AccountNav';
import { Link } from './Link';
import { Logo } from './Logo';

const NAV_ITEMS: readonly { to: string; label: MessageKey }[] = [
  { to: '/play', label: 'nav.play' },
  { to: '/tournaments', label: 'nav.tournaments' },
  { to: '/settings', label: 'nav.settings' },
];

function isCurrent(pathname: string, to: string): boolean {
  const clean = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
  return clean === to || clean.startsWith(`${to}/`);
}

export function Header({ pathname }: { pathname: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  // En Safari un clic no da foco al botón, así que el Escape no pasa por el encabezado: se escucha en el documento.
  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: globalThis.KeyboardEvent): void {
      if (event.key !== 'Escape') return;
      setOpen(false);
      document.getElementById('nav-toggle')?.focus();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  return (
    <header className="header">
      <div className="header-inner">
        <Link
          to="/"
          className="brand"
          aria-current={pathname === '/' ? 'page' : undefined}
          onClick={() => setOpen(false)}
        >
          <Logo className="logo" />
          <span>{t('app.name')}</span>
        </Link>
        <button
          id="nav-toggle"
          type="button"
          className="nav-toggle"
          aria-expanded={open}
          aria-controls="main-nav"
          onClick={() => setOpen(!open)}
        >
          {t('nav.menu')}
        </button>
        <nav id="main-nav" className={open ? 'nav open' : 'nav'} aria-label={t('nav.label')}>
          <ul className="nav-list">
            {NAV_ITEMS.map(({ to, label }) => (
              <li key={to}>
                <Link
                  to={to}
                  className="nav-link"
                  aria-current={isCurrent(pathname, to) ? 'page' : undefined}
                  onClick={() => setOpen(false)}
                >
                  {t(label)}
                </Link>
              </li>
            ))}
            <AccountNav pathname={pathname} onNavigate={() => setOpen(false)} />
          </ul>
        </nav>
      </div>
    </header>
  );
}
