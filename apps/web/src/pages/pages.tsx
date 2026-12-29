import type { ReactNode } from 'react';
import type { MessageKey } from '../i18n';
import type { RouteName } from '../router/routes';
import { ChallengePage } from '../challenge/ChallengePage';
import { GamePage } from '../game/GamePage';
import { PlayerPage } from '../player/PlayerPage';
import { PlayPage } from '../play/PlayPage';
import { AnalysisPage } from '../analysis/AnalysisPage';
import { NewTournamentPage } from '../tournament/NewTournamentPage';
import { TournamentPage } from '../tournament/TournamentPage';
import { TournamentsPage } from '../tournament/TournamentsPage';
import { FreeBoard } from './FreeBoard';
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
  play: { titleKey: 'page.play.title', element: <PlayPage /> },
  challenge: { titleKey: 'page.challenge.title', element: <ChallengePage /> },
  game: { titleKey: 'page.game.title', element: <GamePage /> },
  analysis: { titleKey: 'page.analysis.title', element: <AnalysisPage /> },
  board: { titleKey: 'page.board.title', element: <FreeBoard /> },
  tournaments: { titleKey: 'page.tournaments.title', element: <TournamentsPage /> },
  tournamentNew: { titleKey: 'page.tournamentNew.title', element: <NewTournamentPage /> },
  tournament: { titleKey: 'page.tournament.title', element: <TournamentPage /> },
  player: { titleKey: 'page.player.title', element: <PlayerPage /> },
  settings: { titleKey: 'page.settings.title', element: <Settings /> },
  login: { titleKey: 'page.login.title', element: <Login /> },
  onboarding: { titleKey: 'page.onboarding.title', element: <Onboarding /> },
  privacy: placeholder('page.privacy.title'),
  notFound: { titleKey: 'page.notFound.title', element: <NotFound /> },
};
