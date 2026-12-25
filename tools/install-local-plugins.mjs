import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const defaults = fileURLToPath(new URL('../plugins/', import.meta.url));
export function installLocalPlugins(pluginsDir = defaults, { debugGoldOnly = false } = {}) {
  const sources = fileURLToPath(new URL('./local-plugins/', import.meta.url));
  const ids = debugGoldOnly ? ['debug-gold'] : ['roster-clemnt', 'balance-deploy', 'act3-h2-enemy-balance', 'act3-balance-deploy'];
  const files = [];
  for (const id of ids) {
    const source = path.join(sources, id);
    const manifest = JSON.parse(fs.readFileSync(path.join(source, 'plugin.json'), 'utf8'));
    for (const file of ['plugin.json', ...manifest.data, ...Object.values(manifest.i18n ?? {})]) {
      const dest = path.join(pluginsDir, id, file);
      const bytes = fs.readFileSync(path.join(source, file));
      if (fs.existsSync(dest)) {
        if (fs.readFileSync(dest).equals(bytes)) continue;
        throw new Error(`Local changes in ${dest}; back up and move the plugin folder before reinstalling.`);
      }
      files.push({ dest, bytes });
    }
  }
  for (const { dest, bytes } of files) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, bytes, { flag: 'wx' });
  }
  return ids;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  console.log('Installed:', installLocalPlugins(defaults, { debugGoldOnly: process.argv.includes('--debug-gold-only') }).join(', '));
}
