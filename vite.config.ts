import { defineConfig, type Plugin } from 'vite';

/** Same threshold as the spec's build.chunkSizeWarningLimit (2000 kB). */
const CHUNK_LIMIT_KB = 2000;

/**
 * @dimforge/rapier3d-compat inlines its ~3 MB WebAssembly as base64, so its own chunk is
 * ~4.3 MB by design. Vite's built-in check would then always warn, so this plugin applies the
 * 2000 kB limit to every chunk EXCEPT the isolated rapier vendor chunk (see NOTES.md).
 */
function chunkBudget(): Plugin {
  return {
    name: 'group-dusk-chunk-budget',
    apply: 'build',
    generateBundle(_opts, bundle) {
      for (const [file, out] of Object.entries(bundle)) {
        if (out.type !== 'chunk' || out.name === 'rapier') continue;
        const kb = out.code.length / 1024;
        if (kb > CHUNK_LIMIT_KB) this.warn(`chunk ${file} is ${kb.toFixed(0)} kB (> ${CHUNK_LIMIT_KB} kB)`);
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [chunkBudget()],
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
    // Vite's own check is raised only to clear the rapier chunk; chunkBudget() enforces 2000 kB
    // on everything else.
    chunkSizeWarningLimit: 4600,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { debugName: 'rapier', name: (id: string) => (id.includes('@dimforge/rapier3d-compat') ? 'rapier' : null) },
            { debugName: 'three', name: (id: string) => (id.includes('node_modules/three/') ? 'three' : null) },
          ],
        },
      },
    },
  },
});
