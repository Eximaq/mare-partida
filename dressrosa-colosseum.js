(function (root) {
  'use strict';
  if (root.MareDressrosaColosseum?.load) return;

  // Keep map assets on demand. The Coliseum module owns entry rules, scenes
  // and renderer.prepare(); including this loader does not start the activity.
  const document = root.document;
  const sourceUrl = document?.currentScript?.src;
  const source = sourceUrl ? new URL(sourceUrl, document.baseURI) : null;
  const baseUrl = source || document?.baseURI ? new URL('.', source || document.baseURI).href : undefined;
  const assetVersion = source?.searchParams.get('v') || '';
  const dependencies = [
    ['world-ambient-motion.js', 'MareAmbientMotion'],
    ['dressrosa-colosseum-map-data.js', 'MareDressrosaColosseumLayout'],
    ['dressrosa-colosseum-data.js', 'MareDressrosaColosseumData'],
    ['dressrosa-colosseum-terrain.js', 'MareDressrosaColosseumTerrain'],
    ['dressrosa-colosseum-world.js', 'MareDressrosaColosseumWorld'],
  ];
  let pending = null;

  function loadScript(filename, globalName) {
    const ready = () => Boolean(root[globalName]) &&
      (globalName !== 'MareDressrosaColosseumWorld' || typeof root[globalName].createRenderer === 'function');
    if (ready()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      if (!document?.createElement) {
        reject(new Error(`Cannot load ${filename} without a browser document.`));
        return;
      }
      const url = new URL(filename, baseUrl);
      if (assetVersion) url.searchParams.set('v', assetVersion);
      const script = document.createElement('script');
      script.src = url.href;
      script.async = false;
      function finish(error) {
        script.onload = script.onerror = null;
        if (error) {
          script.remove();
          reject(error);
        } else resolve();
      }
      script.onload = () => finish(ready() ? null : new Error(`${filename} did not provide a usable ${globalName}.`));
      script.onerror = () => finish(new Error(`Failed to load ${filename}.`));
      (document.head || document.documentElement).appendChild(script);
    });
  }

  function load() {
    if (pending) return pending;
    let chain = Promise.resolve();
    for (const [filename, globalName] of dependencies) {
      chain = chain.then(() => loadScript(filename, globalName));
    }
    pending = chain.then(() => Object.freeze({
      layout: root.MareDressrosaColosseumLayout,
      data: root.MareDressrosaColosseumData,
      createRenderer(options) {
        return root.MareDressrosaColosseumWorld.createRenderer({ baseUrl, assetVersion, ...options });
      },
    })).catch(error => {
      // Successful dependencies stay reusable; only the failed request is retried.
      pending = null;
      throw error;
    });
    return pending;
  }

  root.MareDressrosaColosseum = Object.freeze({ load });
})(globalThis);
