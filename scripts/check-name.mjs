import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// La palabra prohibida se arma por partes para no escribirla literal en el repo.
const word = ['mens', 'a'].join('');

function buildRegex() {
  return new RegExp(`(?<![\\p{L}\\p{N}])${word}(?:jedrez)?(?![\\p{L}\\p{N}])`, 'giu');
}

/** Devuelve las coincidencias de la palabra prohibida con línea y columna (desde 1). */
export function findForbidden(text) {
  const found = [];
  const lines = text.split('\n');
  lines.forEach((content, i) => {
    for (const match of content.matchAll(buildRegex())) {
      found.push({ line: i + 1, column: match.index + 1, match: match[0] });
    }
  });
  return found;
}

function listFiles() {
  const out = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return out.split('\0').filter(Boolean);
}

function main() {
  const problems = [];
  for (const file of listFiles()) {
    for (const hit of findForbidden(file)) problems.push(`${file} (ruta):${hit.column}`);
    let buffer;
    try {
      buffer = readFileSync(file);
    } catch {
      continue; // borrado y aún listado, o no legible
    }
    if (buffer.includes(0)) continue; // binario
    for (const hit of findForbidden(buffer.toString('utf8'))) {
      problems.push(`${file}:${hit.line}:${hit.column}`);
    }
  }
  if (problems.length > 0) {
    console.error('Palabra prohibida encontrada:');
    for (const p of problems) console.error(`  ${p}`);
    process.exit(1);
  }
  console.log('Control de nombre: sin hallazgos.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
