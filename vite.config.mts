import { defineConfig } from 'vite';
import typescript from '@rollup/plugin-typescript';
import path from 'path';
import { typescriptPaths } from 'rollup-plugin-typescript-paths';

// Two builds, because the formats export differently: `vite build` makes the ES
// module (and the type declarations), `vite build --mode umd` the script-tag file
// and the CommonJS one, which both give the class itself.
export default defineConfig(({ mode }) => {
  const umd = mode === 'umd';

  return {
    plugins: [],
    resolve: {
      alias: [
        {
          find: '~',
          replacement: path.resolve(__dirname, './src'),
        },
      ],
    },
    server: {
      port: 3000,
    },
    test: {
      exclude: ['**/node_modules/**', '**/dist/**', '**/e2e/**'],
    },
    build: {
      manifest: !umd,
      // The UMD build runs second and must not delete the ES build.
      emptyOutDir: !umd,
      minify: true,
      reportCompressedSize: true,
      lib: {
        entry: path.resolve(__dirname, umd ? 'src/shubox.umd.ts' : 'src/shubox.ts'),
        formats: umd ? undefined : ['es'],
        name: 'Shubox',
      },
      rollupOptions: {
        external: [],
        plugins: umd
          ? []
          : [
              typescriptPaths({
                preserveExtensions: true,
              }),
              typescript({
                sourceMap: false,
                declaration: true,
                outDir: 'dist',
              }),
            ],
        output: umd
          ? [
              { format: 'umd', name: 'Shubox', entryFileNames: 'shubox.umd.js' },
              // "type": "module" makes node read a .js file as ESM.
              { format: 'cjs', entryFileNames: 'shubox.cjs' },
            ]
          : { format: 'es', entryFileNames: 'shubox.es.js' },
      },
    },
  };
});
