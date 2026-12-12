import { fileURLToPath } from 'node:url';
import { relative } from 'node:path';
import ts from 'typescript';
import { walkSourceFiles } from './lib/walk-source-files';

/**
 * Public / session-lifecycle actions that cannot require an active authenticated capability:
 * - sign-in: unauthenticated by definition (enforces its own per-email lockout).
 * - sign-out: must remain idempotent even after a session has already expired.
 */
const UNAUTHENTICATED_ACTION_ALLOWLIST = new Set([
  'src/backend/features/auth/actions/sign-in.action.ts',
  'src/backend/features/auth/actions/sign-out.action.ts',
]);

/**
 * Actions scoped strictly to the authenticated caller's own account (no role capability needed,
 * but `requireActor()` is still mandatory).
 */
const SELF_SCOPED_ACTIONS = new Set([
  'src/backend/features/auth/actions/change-password.action.ts',
]);

/** Secondary capability/ownership checks accepted alongside `requireActor()`. */
const SECONDARY_GUARDS = new Set([
  'canPerform',
  'assertEntryAccess',
  'assertMataKuliahPengampu',
  'assertFileReadable',
]);

/** Screen-only redirect guards that break `runAction` if called inside a Server Action. */
const FORBIDDEN_REDIRECT_GUARDS = new Set([
  'requireSessionUser',
  'requireCapability',
]);

function toPosix(path: string): string {
  return path.replace(/\\/g, '/');
}

function collectActionImports(sourceFile: ts.SourceFile): { delegatedActions: Set<string>; touchesDb: boolean } {
  const delegatedActions = new Set<string>();
  let touchesDb = false;

  for (const statement of sourceFile.statements) {
    if (!ts.isImportDeclaration(statement) || statement.importClause?.isTypeOnly) continue;
    if (!ts.isStringLiteral(statement.moduleSpecifier)) continue;
    const specifier = statement.moduleSpecifier.text;

    if (specifier.endsWith('/db/client') || specifier.endsWith('/with-actor')) {
      touchesDb = true;
    }

    if (specifier.endsWith('.action') && statement.importClause?.namedBindings && ts.isNamedImports(statement.importClause.namedBindings)) {
      for (const element of statement.importClause.namedBindings.elements) {
        if (!element.isTypeOnly) delegatedActions.add(element.name.text);
      }
    }
  }

  return { delegatedActions, touchesDb };
}

function collectCallsInNode(node: ts.Node): Set<string> {
  const calls = new Set<string>();

  function visit(current: ts.Node) {
    if (ts.isCallExpression(current) && ts.isIdentifier(current.expression)) {
      calls.add(current.expression.text);
    }
    ts.forEachChild(current, visit);
  }

  visit(node);
  return calls;
}

function findExportedActionFunction(sourceFile: ts.SourceFile): ts.FunctionDeclaration | null {
  for (const statement of sourceFile.statements) {
    if (!ts.isFunctionDeclaration(statement)) continue;
    const modifiers = ts.canHaveModifiers(statement) ? ts.getModifiers(statement) : undefined;
    const isExported = modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) ?? false;
    if (isExported) return statement;
  }
  return null;
}

/**
 * Verifies every Server Action (`src/backend/**\/*.action.ts`) enforces authentication and
 * authorisation using throwing actor guards (`requireActorCapability` or `requireActor` +
 * capability/ownership check), never redirect-based screen guards. Pure thin wrappers that
 * delegate directly to another guarded `*.action` without touching the DB are allowed.
 */
export function checkActionGuards(root = process.cwd()): string[] {
  const violations: string[] = [];
  const files = walkSourceFiles(`${root}/src/backend`, ['.ts']).filter(
    (file) => file.endsWith('.action.ts') && !file.endsWith('.test.ts'),
  );

  for (const file of files) {
    const relPath = toPosix(relative(root, file));
    if (UNAUTHENTICATED_ACTION_ALLOWLIST.has(relPath)) continue;

    const source = ts.sys.readFile(file) ?? '';
    const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const fn = findExportedActionFunction(sourceFile);

    if (!fn) {
      violations.push(`${relPath}: expected an exported action function declaration`);
      continue;
    }

    const calls = collectCallsInNode(fn);

    for (const forbidden of FORBIDDEN_REDIRECT_GUARDS) {
      if (calls.has(forbidden)) {
        violations.push(`${relPath}: must not call ${forbidden}() inside a Server Action (use requireActor/requireActorCapability instead)`);
      }
    }

    if (calls.has('requireActorCapability')) continue;

    if (calls.has('requireActor')) {
      if (SELF_SCOPED_ACTIONS.has(relPath)) continue;
      const hasSecondary = [...SECONDARY_GUARDS].some((guard) => calls.has(guard));
      if (hasSecondary) continue;
      violations.push(`${relPath}: calls requireActor() without a capability or ownership check (use requireActorCapability or call canPerform/assertEntryAccess)`);
      continue;
    }

    const { delegatedActions, touchesDb } = collectActionImports(sourceFile);
    const delegatesCleanly = !touchesDb && [...delegatedActions].some((actionName) => calls.has(actionName));
    if (delegatesCleanly) continue;

    violations.push(`${relPath}: missing server-side auth guard (expected requireActorCapability or requireActor + capability/ownership check)`);
  }

  return violations;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const violations = checkActionGuards();
  for (const v of violations) console.error(v);
  if (violations.length > 0) process.exit(1);
}
