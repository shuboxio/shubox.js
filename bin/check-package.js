// Checks the built package the way an app sees it: packs it, unpacks it into a
// throwaway project outside this repo, then imports and type-checks it there.
// Run with `npm run test:package`, which builds first.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const repo = resolve(import.meta.dirname, '..');
const app = mkdtempSync(join(tmpdir(), 'shubox-consumer-'));
const modules = join(app, 'node_modules');
const manifest = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8'));

const run = (command, args, cwd = app) => execFileSync(command, args, { cwd, stdio: 'inherit' });

// Link a package from this repo into the throwaway project.
const link = (name) => {
  mkdirSync(join(modules, name, '..'), { recursive: true });
  symlinkSync(join(repo, 'node_modules', name), join(modules, name), 'dir');
};

let failed = false;

try {
  mkdirSync(join(modules, 'shubox'), { recursive: true });
  run('npm', ['pack', '--ignore-scripts', '--silent', '--pack-destination', app], repo);
  run('tar', [
    '-xzf',
    `shubox-${manifest.version}.tgz`,
    '-C',
    join(modules, 'shubox'),
    '--strip-components=1',
  ]);

  // An app gets our `dependencies`, never our `devDependencies`.
  Object.keys(manifest.dependencies).forEach(link);
  // The app's own tooling.
  ['vitest', 'jsdom'].forEach(link);

  writeFileSync(join(app, 'package.json'), JSON.stringify({ type: 'module' }));

  writeFileSync(
    join(app, 'import.test.js'),
    `import { expect, test } from 'vitest';
import Shubox from 'shubox';

test('default import is the Shubox class', () => {
  expect(typeof Shubox).toBe('function');
});
`,
  );

  writeFileSync(
    join(app, 'types.ts'),
    `import Shubox from 'shubox';

// Fails to compile if the types are missing and Shubox silently becomes \`any\`.
type IsAny<T> = 0 extends 1 & T ? true : false;
export const typed: IsAny<typeof Shubox> = false;
`,
  );

  writeFileSync(
    join(app, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        target: 'ESNext',
        lib: ['DOM', 'ESNext'],
        module: 'ESNext',
        moduleResolution: 'bundler',
        strict: true,
        noEmit: true,
        skipLibCheck: false,
      },
      files: ['types.ts'],
    }),
  );

  const checks = {
    'Vitest import': [join(repo, 'node_modules/.bin/vitest'), ['run', '--environment', 'jsdom']],
    'Type check': [join(repo, 'node_modules/.bin/tsc'), ['-p', 'tsconfig.json']],
  };

  for (const [name, [command, args]] of Object.entries(checks)) {
    try {
      run(command, args);
      console.log(`PASS  ${name}`);
    } catch {
      console.error(`FAIL  ${name}`);
      failed = true;
    }
  }
} finally {
  rmSync(app, { recursive: true, force: true });
}

process.exit(failed ? 1 : 0);
