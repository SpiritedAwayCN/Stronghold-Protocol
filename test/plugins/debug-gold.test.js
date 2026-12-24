import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fixture } from '../helpers/contentFixtures.js';
import { installLocalPlugins } from '../../tools/install-local-plugins.mjs';
import { buildContentSet } from '../../server/plugins/contentSet.js';
import { GameData } from '../../server/match/gamedata.js';
import { VERSIONS } from '../../shared/versions.js';
import { makeMatch } from '../match/harness.js';

test('debug-gold is opt-in and covers every mode, including the regulation solo income override', t => {
  const f = fixture(t);
  const dir = path.join(f.dir, 'plugins');
  assert.ok(!installLocalPlugins(dir).includes('debug-gold'));
  const ids = installLocalPlugins(dir, { debugGoldOnly: true });
  assert.deepEqual(ids, ['debug-gold']);
  f.registry.rescan();
  for (const { id: version, family } of VERSIONS) {
    const { problems, data } = buildContentSet({ registry: f.registry, ids, version });
    assert.deepEqual(problems, []);
    for (const mode of Object.keys(data.config.modes)) {
      const gd = new GameData(data, mode);
      for (let r = 1; r <= 15; r++) assert.equal(gd.income(r), 999, `${version} ${mode} R${r}`);
    }
    if (family !== 'regulation') continue;
    for (const [mode, modeId] of [['solo', 'mode_single_funny'], ['coop', 'mode_multi_normal']]) {
      const h = makeMatch({ data, mode, modeId, difficulty: data.config.modes[modeId].difficulty, fake: true, seed: 7 });
      t.after(() => h.m.dispose());
      h.m.startRound(1);
      assert.equal(h.ps('p_0').funds, 999, `${version} ${mode} opening funds`);
    }
  }
});
