import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/cinematic.ts', 'src/scene3d.ts', 'src/decoders.ts'], format: ['esm', 'cjs'], dts: true, clean: true,
  sourcemap: true, splitting: false, treeshake: true, minify: 'terser',
  loader: { '.wasm': 'binary' }, external: ['fs', 'path', 'crypto'], platform: 'browser',
});
