import { Layout } from './components/Layout';
import { useI18n } from './i18n';
import { LobbyProvider } from './lobby/LobbyProvider';
import { PAGES } from './pages/pages';
import { usePathname } from './router/navigation';
import { matchRoute } from './router/routes';

export function App() {
  const { t } = useI18n();
  const pathname = usePathname();
  const page = PAGES[matchRoute(pathname).name];

  return (
    <LobbyProvider>
      <Layout pathname={pathname} title={t(page.titleKey)}>
        {page.element}
      </Layout>
    </LobbyProvider>
  );
}
