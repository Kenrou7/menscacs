export type TimeControlErrorCode =
  | 'invalid_base'
  | 'invalid_increment'
  | 'invalid_days'
  | 'invalid_handicap'
  | 'invalid_elo'
  | 'invalid_time'
  | 'clock_not_running'
  | 'clock_already_running';

export class TimeControlError extends Error {
  readonly code: TimeControlErrorCode;

  constructor(code: TimeControlErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'TimeControlError';
    this.code = code;
  }
}
