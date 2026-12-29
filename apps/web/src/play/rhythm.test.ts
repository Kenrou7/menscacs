import { describe, expect, it } from 'vitest';
import { translate } from '../i18n';
import { clockLabel, rhythmLabel } from './rhythm';

const es = (key: Parameters<typeof translate>[1], params?: Parameters<typeof translate>[2]): string => translate('es', key, params);
const en = (key: Parameters<typeof translate>[1], params?: Parameters<typeof translate>[2]): string => translate('en', key, params);

describe('rhythmLabel', () => {
  it('con reloj es base+incremento', () => {
    expect(clockLabel({ baseMinutes: 5, incrementSeconds: 3 })).toBe('5+3');
    expect(rhythmLabel({ kind: 'clock', baseMinutes: 10, incrementSeconds: 0 }, es)).toBe('10+0');
  });

  it('por correspondencia son días por jugada, con singular y plural', () => {
    expect(rhythmLabel({ kind: 'correspondence', daysPerMove: 3 }, es)).toBe('3 días por jugada');
    expect(rhythmLabel({ kind: 'correspondence', daysPerMove: 1 }, es)).toBe('1 día por jugada');
    expect(rhythmLabel({ kind: 'correspondence', daysPerMove: 1 }, en)).toBe('1 day per move');
    expect(rhythmLabel({ kind: 'correspondence', daysPerMove: 14 }, en)).toBe('14 days per move');
  });
});
