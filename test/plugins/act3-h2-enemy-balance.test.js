import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { installLocalPlugins } from '../../tools/install-local-plugins.mjs';
import { buildContentSet } from '../../server/plugins/contentSet.js';
import { GameData } from '../../server/match/gamedata.js';
import { buildBossWave, buildNormalWave, pickRoundEntry, previewOf } from '../../server/match/waves.js';
import { createRng } from '../../server/sim/rng.js';
import { fixture } from '../helpers/contentFixtures.js';

test('third-period second-half enemy balance is version-specific and restores the requested old factors', t => {
  const f = fixture(t);
  installLocalPlugins(path.join(f.dir, 'plugins'));
  f.registry.rescan();
  const { problems, data } = buildContentSet({ registry: f.registry, ids: ['act3-h2-enemy-balance'], version: 'act3autochess@V3_1_1' });
  assert.deepEqual(problems, []);
  assert.equal(data.factions.entries.enemy_1104_lfkght_3.weight, 0);
  assert.equal(data.factions.entries.enemy_1104_lfkght_3.groupOnly, true);
  assert.equal(data.factions.entries.enemy_1104_lfkght_3.groupWeight, 10);
  assert.equal(data.factions.entries.enemy_1431_lrmzrd_2.weight, 10);
  assert.equal(data.factions.entries.enemy_1431_lrmzrd.firstHalf, false);
  assert.equal(data.enemies.enemy_1168_dumage.beFactor, 1);
  assert.equal(data.enemies.enemy_1195_sfyin_2.beFactor, 0.47);
  assert.equal(data.enemies.enemy_2021_syfish.beFactor, 0.4);
  const oldEnemies = JSON.parse(fs.readFileSync(new URL('../../data/versions/act3autochess-v3_1/enemies.json', import.meta.url), 'utf8'));
  const currentEnemies = JSON.parse(fs.readFileSync(new URL('../../data/versions/act3autochess-v3_1_1/enemies.json', import.meta.url), 'utf8'));
  for (const [key, enemy] of Object.entries(oldEnemies)) {
    if (currentEnemies[key] && enemy.beFactor !== currentEnemies[key].beFactor) assert.equal(data.enemies[key].beFactor, enemy.beFactor, key);
  }
  assert.equal(data.config.modes.mode_multi_abyss.enemyScale[15].hp, 15.964919);
  assert.equal(data.config.modes.mode_multi_abyss.enemyScale[15].speed, 1.3);
  assert.equal(data.config.modes.mode_multi_abyss.enemyScale[15].aspdAdd, 30);

  const { problems: unsupported } = buildContentSet({ registry: f.registry, ids: ['act3-h2-enemy-balance'], version: 'act3autochess@V3_1' });
  assert.equal(unsupported[0]?.code, 'VERSION_UNSUPPORTED');
});

const TITUS = 'enemy_1104_lfkght_3';
const APPRENTICE = 'enemy_1104_lfkght';
const BLOOD = 'enemy_1103_wdkght_2';
const BEAST = 'enemy_1131_sbeast';

function knightWave(gd, round, rng, bossId, solo = false) {
  const picks = [];
  // First eligible REBORN entry in the second half. Exercise the actual group weight.
  picks[round] = pickRoundEntry(gd, () => 0, 'REBORN', round);
  assert.equal(picks[round]?.key, TITUS);
  assert.equal(picks[round].groupOnly, true);
  return bossId ? buildBossWave(gd, rng, { picks }, round, { bossId, solo })
    : buildNormalWave(gd, rng, { picks }, round);
}

function checkGroup(wave, round) {
  const times = key => wave.spawns.filter(s => s.enemyKey === key).map(s => s.time);
  assert.deepEqual(times(TITUS), []);
  const apprentices = times(APPRENTICE).length;
  const blood = times(BLOOD);
  const beasts = times(BEAST);
  if (round >= 14) {
    assert.deepEqual([apprentices, blood.length, beasts.length], [0, 2, 4], wave.templateId);
    assert.ok(previewOf(wave.spawns).every(s => s.enemyKey !== APPRENTICE));
  } else {
    if (round < 12) assert.equal(apprentices, [1, 1, 2, 2][round - 8]);
    else assert.ok(apprentices === 2 || apprentices === 3);
    assert.equal(blood.length, [3, 3, 4, 4, 5, 5][round - 8]);
    assert.ok(beasts.length >= 3 && beasts.length <= 6);
  }
  // Both types arrive throughout the wave. No leading batch of all beasts or all knights.
  assert.ok(Math.min(...blood) < Math.max(...beasts), wave.templateId);
  assert.ok(Math.min(...beasts) < Math.max(...blood), wave.templateId);
  const mixed = previewOf(wave.spawns).filter(s => s.enemyKey === BEAST || s.enemyKey === BLOOD);
  const switches = mixed.filter((s, i) => i && s.enemyKey !== mixed[i - 1].enemyKey).length;
  assert.ok(switches >= Math.min(blood.length, beasts.length), wave.templateId);
  const group = wave.spawns.filter(s => [APPRENTICE, BLOOD, BEAST].includes(s.enemyKey));
  assert.equal(new Set(group.map(s => s.actionIndex)).size, group.length);
  for (const s of group) {
    assert.equal(s.count, 1);
    assert.ok(wave.routes[s.routeIndex]);
    const action = wave.actions.find(a => a.index === s.actionIndex);
    assert.deepEqual([action.key, action.time, action.routeIndex], [s.enemyKey, s.time, s.routeIndex]);
  }
  return beasts.length;
}

test('REBORN ramps up blood knights through R13 and keeps R14–15 free of apprentices', t => {
  const f = fixture(t);
  installLocalPlugins(path.join(f.dir, 'plugins'));
  f.registry.rescan();
  const { data, problems } = buildContentSet({ registry: f.registry, ids: ['act3-h2-enemy-balance'], version: 'act3autochess@V3_1_1' });
  assert.deepEqual(problems, []);
  const gd = new GameData(data, 'mode_multi_abyss');
  assert.notEqual(pickRoundEntry(gd, () => 0, 'REBORN', 7)?.key, TITUS);
  for (let round = 8; round <= 15; round++) {
    const bossId = Object.keys(gd.roundCfg(round).bossTemplates ?? {})[0];
    // Seven intervals cover the rounding odds through R13. R14–15 keep the draws but fix all counts.
    let total = 0;
    const counts = new Set();
    for (let i = 0; i < 7; i++) {
      const roll = (i + 0.5) / 7;
      const draws = round < 12 ? [roll] : [1 - roll, roll];
      const wave = knightWave(gd, round, () => {
        assert.ok(draws.length, 'unexpected extra RNG draw');
        return draws.shift();
      }, bossId);
      assert.equal(draws.length, 0);
      if (round === 12 || round === 13) {
        assert.equal(wave.spawns.filter(s => s.enemyKey === APPRENTICE).length, roll > 0.5 ? 2 : 3);
      }
      const n = checkGroup(wave, round);
      total += n;
      counts.add(n);
    }
    assert.equal(total, round >= 14 ? 7 * 4 : 21 + 3 * (round - 8));
    assert.ok(Math.max(...counts) - Math.min(...counts) <= 1);
    const seeded = () => knightWave(gd, round, createRng(42), bossId);
    assert.deepEqual(seeded().spawns, seeded().spawns);
  }

  // R9's template is out of time order. Preview the actual interleaving, with the apprentice still at 2s.
  const preview = previewOf(knightWave(gd, 9, () => 0).spawns);
  const times = key => preview.filter(s => s.enemyKey === key).map(s => s.t);
  assert.deepEqual(times(BEAST), [7, 17, 41, 65]);
  assert.deepEqual(times(BLOOD), [8, 39, 49]);
  assert.deepEqual(times(APPRENTICE), [2]);

  const fields = [
    [new GameData(data, 'mode_single_funny'), 9, true],
    [gd, 14, false], [gd, 14, true], [gd, 15, false], [gd, 15, true],
  ];
  for (const [game, round, solo] of fields) {
    for (const bossId of Object.keys(game.roundCfg(round).bossTemplates)) {
      const wave = knightWave(game, round, createRng(1), bossId, solo);
      assert.ok(wave.spawns.some(s => s.tag === 'boss'), wave.templateId);
      checkGroup(wave, round);
      if (round >= 14 && !solo) {
        for (const key of [BLOOD, BEAST]) {
          const units = wave.spawns.filter(s => s.enemyKey === key);
          const left = units.filter(s => wave.routes[s.routeIndex].end[1] < 10);
          assert.equal(left.length, units.length / 2, wave.templateId);
        }
      }
    }
  }
});
