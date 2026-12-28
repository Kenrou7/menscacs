import { describe, expect, it } from 'vitest';
import { envConfig, parseArgs, publicUrl, replacePlaceholder } from './prepare.mjs';

const REAL = '1b2c3d4e-0000-4000-8000-123456789abc';

describe('envConfig', () => {
  it('elige nombres por entorno', () => {
    expect(envConfig('production').database).toBe('menscacs');
    expect(envConfig('dev').database).toBe('menscacs-dev');
    expect(envConfig('dev').placeholder).not.toBe(envConfig('production').placeholder);
  });
  it('rechaza entornos desconocidos', () => {
    expect(() => envConfig('staging')).toThrow(/inválido/);
    expect(() => envConfig(undefined)).toThrow(/inválido/);
  });
});

describe('replacePlaceholder', () => {
  const toml = `a = "${envConfig('production').placeholder}"\nb = "${envConfig('dev').placeholder}"\n`;
  it('reemplaza solo el marcador del entorno', () => {
    const out = replacePlaceholder(toml, envConfig('dev').placeholder, REAL);
    expect(out).toContain(`b = "${REAL}"`);
    expect(out).toContain(envConfig('production').placeholder);
  });
  it('falla si falta el marcador', () => {
    expect(() => replacePlaceholder('nada', envConfig('dev').placeholder, REAL)).toThrow(/marcador/);
  });
  it('falla si el id no es un UUID', () => {
    expect(() => replacePlaceholder(toml, envConfig('dev').placeholder, 'xyz')).toThrow(/UUID/);
  });
});

describe('publicUrl', () => {
  it('arma la URL por entorno', () => {
    expect(publicUrl('production', 'menscacs.pages.dev')).toBe('https://menscacs.pages.dev');
    expect(publicUrl('dev', 'menscacs.pages.dev')).toBe('https://dev.menscacs.pages.dev');
  });
});

describe('parseArgs', () => {
  it('lee --env', () => {
    expect(parseArgs(['--env', 'dev'])).toEqual({ env: 'dev' });
  });
  it('falla sin --env', () => {
    expect(() => parseArgs([])).toThrow();
  });
});
