import { t } from './i18n';

export function App() {
  return (
    <main className="home">
      <h1>{t('app.name')}</h1>
      <p>{t('home.welcome')}</p>
    </main>
  );
}
