import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { installLocalPlugins } from '../../tools/install-local-plugins.mjs';
import { buildContentSet } from '../../server/plugins/contentSet.js';
import { fixture } from '../helpers/contentFixtures.js';

const VERSIONS = ['act3autochess@V3_1', 'act3autochess@V3_1_1'];
const PREP_TIMES = [85, 85, 85, 115, 115, 120, 125, 125, 145, 145, 145, 145, 180, 225, 250];

test('act3 balance changes prep time and Hidden Core threshold in both regulation versions only', t => {
  const f = fixture(t);
  installLocalPlugins(path.join(f.dir, 'plugins'));
  f.registry.rescan();

  for (const version of VERSIONS) {
    const base = buildContentSet({ registry: f.registry, ids: [], version });
    const result = buildContentSet({ registry: f.registry, ids: ['act3-balance-deploy'], version });
    assert.deepEqual(base.problems, []);
    assert.deepEqual(result.problems, []);
    assert.equal(result.data.config.hiddenCore.multi, 350);
    assert.deepEqual(result.data.factions, base.data.factions);
    assert.deepEqual(
      Object.values(result.data.config.modes.mode_multi_abyss.rounds).map(round => round.prepTime),
      PREP_TIMES,
    );
    assert.equal(result.data.config.hiddenCore.single, base.data.config.hiddenCore.single);
  }

  const unsupported = buildContentSet({
    registry: f.registry,
    ids: ['act3-balance-deploy'],
    version: 'act2autochess',
  });
  assert.equal(unsupported.problems[0]?.code, 'VERSION_UNSUPPORTED');

  const patch = JSON.parse(fs.readFileSync(
    new URL('../../tools/local-plugins/act3-balance-deploy/data/balance.json', import.meta.url),
    'utf8',
  ));
  assert.ok(patch.ops.every(op => op.file === 'config'));
  assert.ok(patch.ops.every(op => op.path[0] === 'modes' || op.path[0] === 'hiddenCore'));
});
