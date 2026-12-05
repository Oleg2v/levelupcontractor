/** List the real hashed client modules so the browser can warm them without evaluating
 * a renderer. Astro 7 builds the client and server through separate Vite environments. */
export default function lotPrefetch() {
  return {
    name: 'lot-planner-prefetch',
    apply: 'build',
    applyToEnvironment: environment => environment.name === 'client',
    generateBundle(_options, bundle) {
      const files = new Set();
      function visit(name) {
        const chunk = bundle[name];
        if (!chunk || chunk.type !== 'chunk' || files.has(name)) return;
        files.add(name);
        chunk.imports.forEach(visit);
      }
      for (const chunk of Object.values(bundle)) {
        if (chunk.type === 'chunk' && /\/components\/lot\/(scene\/stage|map)\.ts$/.test(chunk.facadeModuleId || '')) {
          visit(chunk.fileName);
        }
      }
      if (files.size) this.emitFile({
        type: 'asset', fileName: 'lot-planner-chunks.json',
        source: JSON.stringify([...files].sort().map(file => '/' + file)),
      });
    },
  };
}
