export type TournamentErrorCode =
  | 'too_few_players'
  | 'duplicate_player'
  | 'invalid_elo'
  | 'invalid_cycles'
  | 'unknown_player';

export class TournamentError extends Error {
  readonly code: TournamentErrorCode;

  constructor(code: TournamentErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'TournamentError';
    this.code = code;
  }
}
