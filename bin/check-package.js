// Checks the built package the way an app sees it: packs it, unpacks it into a
// throwaway project outside this repo, then imports, requires and type-checks
// it there.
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
  run(
    'npm',
    ['pack', '--ignore-scripts', '--dry-run=false', '--silent', '--pack-destination', app],
    repo,
  );
  run('tar', [
    '-xzf',
    `shubox-${manifest.version}.tgz`,
    '-C',
    join(modules, 'shubox'),
    '--strip-components=1',
  ]);

  // An app gets our `dependencies`, never our `devDependencies`.
  Object.keys(manifest.dependencies ?? {}).forEach(link);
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

  // Run by node itself, as a CommonJS app would be: no bundler or test runner
  // to paper over how the package resolves.
  writeFileSync(
    join(app, 'require.cjs'),
    `const assert = require('node:assert');

const check = (Shubox, from) => {
  assert.strictEqual(typeof Shubox, 'function', from + ' does not give the Shubox class');
  assert(new Shubox.OfflineError() instanceof Shubox.ShuboxError, from + ' lacks the errors');
};

check(require('shubox'), "require('shubox')");
// For tools that read \`main\` and not \`exports\`.
check(require('./node_modules/shubox/' + require('./node_modules/shubox/package.json').main), 'main');
`,
  );

  writeFileSync(
    join(app, 'errors.test.js'),
    `import { expect, test } from 'vitest';
import Shubox, { OfflineError, ShuboxError } from 'shubox';

test('errors raised by the library are instances of the exported classes', () => {
  document.body.innerHTML = '<div id="upload"></div>';
  const shubox = new Shubox('#upload', { key: 'test' });
  let raised;
  document
    .getElementById('upload')
    .addEventListener('shubox:error', (event) => (raised = event.detail.error));

  Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
  shubox.upload(new File(['x'], 'x.png', { type: 'image/png' }));

  expect(raised).toBeInstanceOf(OfflineError);
  expect(raised).toBeInstanceOf(ShuboxError);
});
`,
  );

  writeFileSync(
    join(app, 'script-tag.test.js'),
    `import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('a script tag still gets the class, with the errors attached', () => {
  const source = readFileSync('node_modules/shubox/dist/shubox.umd.js', 'utf8');
  // Run it the way a <script> tag does: no exports, module or define in scope.
  new Function(source)();

  expect(typeof window.Shubox).toBe('function');
  expect(new window.Shubox.OfflineError()).toBeInstanceOf(window.Shubox.ShuboxError);
});

test('a bare unpkg or jsDelivr URL serves the script-tag file', () => {
  const manifest = JSON.parse(readFileSync('node_modules/shubox/package.json', 'utf8'));

  expect(manifest.unpkg).toBe('./dist/shubox.umd.js');
  expect(manifest.jsdelivr).toBe('./dist/shubox.umd.js');
});
`,
  );

  writeFileSync(
    join(app, 'types.ts'),
    `import Shubox, {
  NetworkError,
  OfflineError,
  ShuboxError,
  SignatureError,
  TimeoutError,
  UploadError,
  ValidationError,
  type ShuboxUserOptions,
} from 'shubox';

export const errors: (new (...args: never[]) => ShuboxError)[] = [
  NetworkError,
  OfflineError,
  SignatureError,
  TimeoutError,
  UploadError,
  ValidationError,
];

// Fails to compile if the types are missing and Shubox silently becomes \`any\`.
type IsAny<T> = 0 extends 1 & T ? true : false;
export const typed: IsAny<typeof Shubox> = false;

// Shubox events and their detail are typed wherever the package is imported.
export const listen = (el: HTMLElement) =>
  el.addEventListener('shubox:success', (event) => {
    const url: string | undefined = event.detail.file.s3url;
    return url;
  });
export const options: ShuboxUserOptions = { key: 'k', maxFiles: 1 };
`,
  );

  // A CommonJS app gets the class itself from require(), and the types must say so.
  writeFileSync(
    join(app, 'require-types.cts'),
    `import Shubox = require('shubox');
// These compile to require() too.
import Default, { OfflineError, ShuboxError } from 'shubox';
import type * as esm from 'shubox' with { 'resolution-mode': 'import' };

type IsAny<T> = 0 extends 1 & T ? true : false;
export const typed: IsAny<typeof Shubox> = false;

export const shubox: Shubox = new Default('#upload', { key: 'k' });
export const options: Shubox.ShuboxUserOptions = { key: 'k', maxFiles: 1 };

export const errors: (new (...args: never[]) => Shubox.ShuboxError)[] = [
  Shubox.NetworkError,
  Shubox.OfflineError,
  Shubox.SignatureError,
  Shubox.TimeoutError,
  Shubox.UploadError,
  Shubox.ValidationError,
];
export const isOffline = (error: ShuboxError) => error instanceof OfflineError;

export type Exported = [
  Shubox.ExtraParams,
  Shubox.ShuboxEventDetails,
  Shubox.ShuboxEventMap,
  Shubox.ShuboxFileEventDetail,
  Shubox.UploadFile,
  Shubox.UploadStatus,
];

// Whatever the ES module exports by name is also a property of the class.
type Missing = Exclude<keyof typeof esm, 'default' | keyof typeof Shubox>;
export const complete: [Missing] extends [never] ? true : Missing = true;

// @ts-expect-error: there is no \`default\` on what require() gives.
Shubox.default;

export const listen = (el: HTMLElement) =>
  el.addEventListener('shubox:success', (event) => {
    const url: string | undefined = event.detail.file.s3url;
    return url;
  });
`,
  );

  // \`bundler\` is how Vite and webpack apps resolve; the others are how node does.
  const typeChecks = [
    ['bundler', 'ESNext', 'types.ts'],
    ['node16', 'node16', 'types.ts'],
    ['node16', 'node16', 'require-types.cts'],
    ['nodenext', 'nodenext', 'types.ts'],
    ['nodenext', 'nodenext', 'require-types.cts'],
  ].map(([moduleResolution, module, file]) => {
    const config = `tsconfig.${moduleResolution}.${file}.json`;
    writeFileSync(
      join(app, config),
      JSON.stringify({
        compilerOptions: {
          target: 'ESNext',
          lib: ['DOM', 'ESNext'],
          module,
          moduleResolution,
          strict: true,
          noEmit: true,
          skipLibCheck: false,
        },
        files: [file],
      }),
    );

    return [
      `Type check ${file} (${moduleResolution})`,
      [join(repo, 'node_modules/.bin/tsc'), ['-p', config]],
    ];
  });

  const checks = {
    'Vitest import': [join(repo, 'node_modules/.bin/vitest'), ['run', '--environment', 'jsdom']],
    'CommonJS require': [process.execPath, ['require.cjs']],
    ...Object.fromEntries(typeChecks),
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
