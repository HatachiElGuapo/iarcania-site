#!/usr/bin/env node
// npm run audit:rsc
//
// Guardia #1 contra "Functions cannot be passed directly to Client
// Components": un Server Component (archivo .tsx sin "use client") que
// pasa una función armada ahí mismo (adaptador FormData→acción tipada,
// closure de onClick/onResult, etc.) a un componente — host element como
// <form> o uno "use client" — revienta en producción apenas React intenta
// serializarla para el cliente. Pasó dos veces ya: los botones +/- de
// Vicios/"trabajo" en app/dashboard/habitos/page.tsx envolvían la Server
// Action real en `async (fd) => { await accion(fd); }` en vez de pasarla
// directo.
//
// No hace análisis de tipos — es un lint de texto: busca, en archivos SIN
// "use client" (ni "use server", que son puras acciones, no JSX), cualquier
// prop con cara de handler (action, on<Algo>, render<Algo>) cuyo valor sea
// un literal de función armado ahí mismo (arrow function o `function`).
// Una Server Action importada y pasada tal cual (`action={miAccion}`) o
// con `.bind(...)` no matchea — son referencias válidas, no closures.
//
// Guardia #2 contra "Attempted to call X from the server but X is on the
// client" (digest 4248019229, visto en producción: page.tsx, un Server
// Component, importaba countReviewed de secondary-section.tsx, un
// archivo "use client" — CUALQUIER export de un módulo "use client" se
// vuelve una referencia de cliente al cruzar a un Server Component, no
// solo sus componentes JSX; llamarlo como función revienta en runtime).
// Heurística: en un Server Component, un import nombrado cuyo nombre
// EXPORTADO empieza en minúscula (convención de este repo: los
// componentes JSX siempre arrancan en mayúscula, ver countReviewed/
// cascadeDoneInGroups vs. SecondaryCard/PastSecondaryRowButtons)
// resuelto a un archivo que empieza con "use client" es justamente ese
// patrón. Imports de tipo (`import type {...}` o especificadores `type
// X`) no cuentan — esos no cruzan a runtime. Imports de paquetes
// externos (sin "./" ni "@/") se ignoran — no hay nada que resolver ahí.
//
// Ambas son lints de texto, no análisis de tipos — falsos positivos
// posibles se resuelven a mano: son guardrails, no type-checkers.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, dirname } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const SCAN_DIR = join(ROOT, "app");

const HANDLER_PROP = /\b(action|on[A-Z]\w*|render(?:[A-Z]\w*)?)\s*=\s*\{\s*(async\s+)?(\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>|function\b)/g;
const NAMED_IMPORT = /import\s+(type\s+)?\{([^}]*)\}\s*from\s*["']([^"']+)["']/g;

function lineAt(source, index) {
  let line = 1;
  for (let i = 0; i < index; i++) if (source[i] === "\n") line++;
  return line;
}

function walk(dir, files) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      walk(full, files);
    } else if (entry.endsWith(".tsx")) {
      files.push(full);
    }
  }
  return files;
}

function startsWithDirective(source, directive) {
  const head = source.slice(0, 64).trimStart();
  return new RegExp(`^["']${directive}["']`).test(head);
}

// Resuelve un import relativo ("./foo") o con el alias "@/" ("@/lib/foo")
// al archivo .ts/.ts(x)/index.ts(x) real — null si es un paquete externo
// (sin "./" ni "@/") o si no se encuentra ningún candidato.
const EXT_CANDIDATES = (base) => [`${base}.tsx`, `${base}.ts`, join(base, "index.tsx"), join(base, "index.ts")];

function resolveImportPath(fromFile, importPath) {
  let base;
  if (importPath.startsWith(".")) {
    base = join(dirname(fromFile), importPath);
  } else if (importPath.startsWith("@/")) {
    base = join(ROOT, importPath.slice(2));
  } else {
    return null;
  }
  for (const candidate of EXT_CANDIDATES(base)) {
    try {
      if (statSync(candidate).isFile()) return candidate;
    } catch {
      // sigue probando
    }
  }
  return null;
}

const useClientCache = new Map();
function isUseClientFile(path) {
  if (useClientCache.has(path)) return useClientCache.get(path);
  let result = false;
  try {
    result = startsWithDirective(readFileSync(path, "utf8"), "use client");
  } catch {
    // archivo no encontrado — no es nuestro problema acá
  }
  useClientCache.set(path, result);
  return result;
}

const files = walk(SCAN_DIR, []);
const inlineFnFindings = [];
const clientFnImportFindings = [];

for (const file of files) {
  const source = readFileSync(file, "utf8");
  // La directiva debe ser el primer statement del archivo — alcanza con
  // mirar el arranque (no toleramos comentarios antes, igual que el resto
  // de esta base de código).
  const isClient = startsWithDirective(source, "use client");
  const isServerOnly = startsWithDirective(source, "use server");
  if (isClient || isServerOnly) continue;

  let match;
  HANDLER_PROP.lastIndex = 0;
  while ((match = HANDLER_PROP.exec(source))) {
    inlineFnFindings.push({
      file: relative(ROOT, file),
      line: lineAt(source, match.index),
      prop: match[1],
      snippet: source.slice(match.index, match.index + 80).replace(/\s+/g, " ").trim(),
    });
  }

  NAMED_IMPORT.lastIndex = 0;
  while ((match = NAMED_IMPORT.exec(source))) {
    const [, typeOnlyImport, specifierList, importPath] = match;
    if (typeOnlyImport) continue;
    const targetFile = resolveImportPath(file, importPath);
    if (!targetFile || !isUseClientFile(targetFile)) continue;

    for (const rawSpecifier of specifierList.split(",")) {
      const specifier = rawSpecifier.trim();
      if (!specifier || specifier.startsWith("type ")) continue;
      const exportedName = specifier.split(/\s+as\s+/)[0].trim();
      if (!/^[a-z_]/.test(exportedName)) continue; // componente (Mayúscula) — no nos interesa
      clientFnImportFindings.push({
        file: relative(ROOT, file),
        line: lineAt(source, match.index),
        name: exportedName,
        importPath,
        targetFile: relative(ROOT, targetFile),
      });
    }
  }
}

let hasFindings = false;

if (inlineFnFindings.length > 0) {
  hasFindings = true;
  console.error(
    `audit:rsc — ${inlineFnFindings.length} función(es) armada(s) inline en Server Components (prop cruza a un componente/host, no es una referencia a una Server Action):\n`,
  );
  for (const f of inlineFnFindings) {
    console.error(`  ${f.file}:${f.line}  prop "${f.prop}"\n    ${f.snippet}`);
  }
  console.error(
    '\nMové el adaptador a un archivo "use server" propio (o la Server Action tal cual, sin envolverla), o hacé que el componente cliente importe la acción y reciba solo datos planos.',
  );
}

if (clientFnImportFindings.length > 0) {
  hasFindings = true;
  if (inlineFnFindings.length > 0) console.error("");
  console.error(
    `audit:rsc — ${clientFnImportFindings.length} import(s) de función (no componente) de un archivo "use client" desde un Server Component — revienta en runtime ("Attempted to call X from the server but X is on the client"):\n`,
  );
  for (const f of clientFnImportFindings) {
    console.error(`  ${f.file}:${f.line}  "${f.name}" importado de "${f.importPath}" (${f.targetFile}, "use client")`);
  }
  console.error(
    '\nMové esa función (si es pura, sin DB ni React) a un archivo sin "use client" — ver lib/plan/secondary-bands.ts — e importala desde ahí en ambos lados.',
  );
}

if (!hasFindings) {
  console.log("audit:rsc — OK, no se encontraron funciones armadas inline ni imports de función cliente en Server Components.");
  process.exit(0);
}

process.exit(1);
