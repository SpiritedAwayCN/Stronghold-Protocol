import { DEFAULT_VERSION } from './versions.js';

const LOCAL_PLUGINS = new Set(['balance-deploy', 'roster-clemnt']);

/** Preserve content identity and loading; only these local adjustments keep normal progression. */
export function countsForProgress(content, version = DEFAULT_VERSION) {
  if (!content || content.vanilla === true) return true;
  if ((version ?? DEFAULT_VERSION) !== DEFAULT_VERSION || !Array.isArray(content.plugins) || !content.plugins.length) return false;
  // Room cosmetics are recorded separately by vs. Historical records contain id@version strings.
  const gameplay = content.plugins.filter((p) => p?.class !== 'cosmetic');
  return gameplay.length > 0 && gameplay.every((p) => {
    if (typeof p === 'string') return LOCAL_PLUGINS.has(p.split('@')[0]);
    return p?.class === 'content' && LOCAL_PLUGINS.has(p.id);
  });
}
