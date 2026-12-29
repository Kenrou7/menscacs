import type { ReactNode } from 'react';
import type { MessageKey } from '../i18n';
import type { RouteName } from '../router/routes';
import { GamePage } from '../game/GamePage';
import { AnalysisBoard } from './AnalysisBoard';
import { Home } from './Home';
import { Login } from './Login';
import { NotFound } from './NotFound';
import { Onboarding } from './Onboarding';
import { Placeholder } from './Placeholder';
import { Settings } from './Settings';

interface Page {
  titleKey: MessageKey;
  element: ReactNode;
}

function placeholder(titleKey: MessageKey): Page {
  return { titleKey, element: <Placeholder titleKey={titleKey} /> };
}

/** Qué se muestra en cada ruta. */
export const PAGES: Record<RouteName, Page> = {
  home: { titleKey: 'app.name', element: <Home /> },
  play: placeholder('page.play.title'),
  challenge: placeholder('page.challenge.title'),
  game: { titleKey: 'page.game.title', element: <GamePage /> },
  analysis: { titleKey: 'page.analysis.title', element: <AnalysisBoard /> },
  tournaments: placeholder('page.tournaments.title'),
  tournamentNew: placeholder('page.tournamentNew.title'),
  tournament: placeholder('page.tournament.title'),
  player: placeholder('page.player.title'),
  settings: { titleKey: 'page.settings.title', element: <Settings /> },
  login: { titleKey: 'page.login.title', element: <Login /> },
  onboarding: { titleKey: 'page.onboarding.title', element: <Onboarding /> },
  privacy: placeholder('page.privacy.title'),
  notFound: { titleKey: 'page.notFound.title', element: <NotFound /> },
};
