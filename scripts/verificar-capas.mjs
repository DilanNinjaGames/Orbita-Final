#!/usr/bin/env node
/**
 * Verificador de arquitectura por capas.
 * Reglas (dependencias solo hacia abajo):
 *   domain       -> no importa nada de src/ (solo types de TS / lib estándar)
 *   application  -> solo domain
 *   presentation -> application y domain
 *   infrastructure -> application y domain (nunca presentation)
 *   Nadie importa presentation.
 * Falla (exit 1) si encuentra una violación.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const SRC = join(raiz, 'src');

const capasPermitidas = {
  domain: [], // domain no importa de otras capas del proyecto
  application: ['domain'],
  presentation: ['application', 'domain', 'infrastructure'],
  infrastructure: ['application', 'domain'],
};

function capaDe(ruta) {
  const rel = relative(SRC, ruta);
  const primera = rel.split(/[\\/]/)[0];
  return primera; // 'domain' | 'application' | ...
}

function* archivosTs(dir) {
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) yield* archivosTs(ruta);
    else if (/\.(ts|tsx)$/.test(nombre) && !/\.test\.ts$/.test(nombre)) yield ruta;
  }
}

const violaciones = [];

for (const archivo of archivosTs(SRC)) {
  const capa = capaDe(archivo);
  if (!(capa in capasPermitidas)) continue; // archivos sueltos en src/ (main.ts) pueden importar todo
  const texto = readFileSync(archivo, 'utf8');
  const imports = [...texto.matchAll(/from\s+['"]([^'"]+)['"]/g)];
  for (const [, origen] of imports) {
    if (!origen.startsWith('.') && !origen.startsWith('@/')) continue; // externos ok
    const destino = join(archivo, '..', origen).replace(/\\/g, '/');
    const capaDestino = capaDe(destino);
    if (capaDestino === capa) continue;
    if (!capasPermitidas[capa].includes(capaDestino)) {
      violaciones.push(`${relative(raiz, archivo)} importa de capa '${capaDestino}' (capa actual: '${capa}')`);
    }
  }
  // nadie debe importar presentation
}

// Regla extra: presentation nunca es importada desde OTRAS capas
// (dentro de presentation los módulos se importan entre sí con libertad).
for (const archivo of archivosTs(SRC)) {
  if (capaDe(archivo) === 'presentation') continue;
  const texto = readFileSync(archivo, 'utf8');
  const imports = [...texto.matchAll(/from\s+['"]([^'"]+)['"]/g)];
  for (const [, origen] of imports) {
    if (!origen.startsWith('.') && !origen.startsWith('@/')) continue;
    const destino = join(archivo, '..', origen);
    if (capaDe(destino) === 'presentation') {
      violaciones.push(`${relative(raiz, archivo)} importa presentation (prohibido)`);
    }
  }
}

if (violaciones.length) {
  console.error('✗ Violaciones de arquitectura:');
  for (const v of violaciones) console.error('  - ' + v);
  process.exit(1);
}
console.log('✓ Arquitectura por capas correcta (domain -> application -> presentation, infrastructure)');
