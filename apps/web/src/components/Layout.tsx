import { useEffect, useRef, type ReactNode } from 'react';
import { useI18n } from '../i18n';
import { ChallengeNotice } from '../lobby/ChallengeNotice';
import { Footer } from './Footer';
import { Header } from './Header';

interface LayoutProps {
  pathname: string;
  /** Título de la página, para la pestaña del navegador. */
  title: string;
  children: ReactNode;
}

export function Layout({ pathname, title, children }: LayoutProps) {
  const { t } = useI18n();
  const first = useRef(true);

  useEffect(() => {
    document.title = pathname === '/' ? title : `${title} · ${t('app.name')}`;
  }, [pathname, title, t]);

  // Al navegar se lleva el foco al título y se vuelve arriba, como al cargar una página nueva.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const heading = document.querySelector<HTMLElement>('main h1');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        {t('nav.skip')}
      </a>
      <Header pathname={pathname} />
      <ChallengeNotice pathname={pathname} />
      <main id="main" className="main">
        {children}
      </main>
      <Footer />
    </div>
  );
}
