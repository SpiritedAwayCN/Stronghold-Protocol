// 第三期下半 enemy, leader, wave and stage changes (act3autochess@V3_1_1).
// Numbers are the built tables. V3_1 stays on its own table.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, chessRec, enemyRec } from '../helpers/battleHarness.js';
import * as enemiesMod from '../../server/sim/content/enemies.js';
import { REGULATION_KITS } from '../../server/sim/content/enemies/regulation.js';
import { getVersionData } from '../../server/data.js';
import { GameData } from '../../server/match/gamedata.js';
import { pickRoundEntry, replacedCount, setupMatchWaves } from '../../server/match/waves.js';
import { createRng } from '../../server/sim/rng.js';
import { setGameData } from '../../server/sim/content/support/index.js';

const V31 = getVersionData('act3autochess@V3_1');
const V = getVersionData('act3autochess@V3_1_1');
const UCOMMD = 'enemy_1111_ucommd_2';
const POG = 'enemy_1401_pogpro_2';
const NOTE = 'enemy_9025_aclts';
const GIANT = 'enemy_9024_acsgnt';
const QUIET = Object.freeze({ warn() {}, error() {}, info() {}, log() {} });

const BIG = [];
for (let dr = -4; dr <= 4; dr++) for (let dc = -12; dc <= 12; dc++) BIG.push([dr, dc]);
const CHESS = {
  t_one: chessRec({ id: 't_one', profession: 'TANK', stats: { atk: 0, maxHp: 1e7, def: 0, res: 0, blockCnt: 1 }, rangeGrid: [[0, 0]], skill: null }),
  t_two: chessRec({ id: 't_two', profession: 'TANK', stats: { atk: 0, maxHp: 1e7, def: 0, res: 0, blockCnt: 2 }, rangeGrid: [[0, 0]], skill: null }),
  t_gun: chessRec({ id: 't_gun', profession: 'SNIPER', projectile: 'none', stats: { atk: 0, maxHp: 1e7, def: 0, res: 0, blockCnt: 0 }, rangeGrid: BIG, skill: null }),
};

const waitAt = (y, x) => ({ motion: 'WALK', start: [y, x], end: [y, x], steps: [{ t: 'wait', s: 99999 }] });

function fight(o = {}) {
  const { units = [], setup = null, kind = 'normal', ...rest } = o;
  return makeBattle({
    content: 'generic', extraContent: [enemiesMod], seed: 1, autoFinish: false, timeLimit: 30, kind,
    defs: { enemies: V.enemies, chess: CHESS },
    units, setup, ...rest,
  });
}

const KNIGHT = 'enemy_1413_mmstck';
const knightRoute = { motion: 'WALK', start: [9, 10], end: [9, 2], checkpoints: [] };

const SODA = 'enemy_10146_nscola';

for (const data of [V31, V]) {
  test(`${data.config.version.id}: soda bounty accelerates on its route and caps at 25 additive layers`, () => {
    const h = fight({ defs: { enemies: data.enemies } });
    h.step();
    const card = data.choices.cards.bounty.find(c => c.effectId === 'enemyeffect_10_6');
    const e = h.spawn(card.enemyKey, { route: { ...knightRoute, motion: 'FLY' }, tag: 'bounty' });
    const start = e.x;
    h.run(0.4);
    assert.equal(e.s.moveSpeed, 0.3, 'no acceleration before the first check');
    h.run(0.1);
    assert.ok(Math.abs(e.s.moveSpeed - 0.39) < 1e-9);
    const first = e.x;
    h.run(0.5);
    assert.ok(first - e.x > start - first, 'the second half-second travels farther');
    const capped = h.spawn(SODA, { route: { ...waitAt(9, 9), motion: 'FLY' } });
    h.run(13);
    assert.ok(Math.abs(capped.s.moveSpeed - 0.3 * (1 + 25 * 0.3)) < 1e-9);
    h.b.addBuff(capped, { key: 'test:slow', mods: { moveMul: 0.5 } });
    assert.ok(Math.abs(capped.s.moveSpeed - 1.275) < 1e-9);
  });
}

test('soda resets only on the half-second stun/bind check; freeze and sleep keep building', () => {
  for (const status of ['stun', 'bind', 'freeze', 'sleep']) {
    const h = fight();
    h.step();
    const e = h.spawn(SODA, { route: { ...waitAt(9, 9), motion: 'FLY' } });
    h.run(1.1);
    h.b.applyStatus(e, status, { duration: 1 });
    assert.equal(e.buffs.find(x => x.key === 'ab:nscolaSpeed').mods.moveMul, 1.6, 'not reset immediately');
    h.run(0.4);
    const reset = status === 'stun' || status === 'bind';
    assert.equal(e.buffs.find(x => x.key === 'ab:nscolaSpeed').mods.moveMul, reset ? 1 : 1.9, status);
    assert.ok(Math.abs(e.s.moveSpeed - (status === 'bind' ? 0 : reset ? 0.3 : 0.57)) < 1e-9, status);
    h.run(1);
    assert.ok(Math.abs(e.s.moveSpeed - (reset ? 0.39 : 0.75)) < 1e-9, `${status}: next check`);
  }
});

test('soda block check clears layers but holds the old speed until unblocked', () => {
  const h = fight({ units: [{ chessId: 't_one', row: 9, col: 9 }] });
  h.step();
  const e = h.spawn(SODA, { route: { ...waitAt(9, 9), motion: 'FLY' } });
  h.run(1);
  const speed = e.s.moveSpeed;
  const blocker = h.unit('t_one');
  h.b.addBuff(blocker, { key: 'test:airBlock', flags: { blockFly: true } });
  h.run(0.5);
  assert.equal(e.blockedBy, blocker);
  assert.equal(e.s.moveSpeed, speed);
  h.b.applyStatus(blocker, 'stun', { duration: 1 });
  h.run(0.5);
  assert.ok(!e.blockedBy);
  assert.ok(Math.abs(e.s.moveSpeed - 0.39) < 1e-9, 'starts with one new layer, not the old layers');
});

test('soda takes 12 sourceless true damage every 0.1 s even silenced or stunned, and can die from it', () => {
  const h = fight({ captureNoisy: true, hooks: ['damaged'] });
  h.step();
  const e = h.spawn(SODA, { route: { ...waitAt(9, 9), motion: 'FLY' } });
  h.b.applyStatus(e, 'silence', { duration: 5 });
  h.b.applyStatus(e, 'stun', { duration: 5 });
  h.run(1);
  const hits = h.hooksOf('damaged').filter(c => c.target === e);
  assert.equal(hits.length, 10);
  assert.ok(hits.every(c => c.source === null && c.dmg.type === 'true' && c.amount === 12 && !c.dmg.tags.includes('hpLoss')));
  assert.equal(e.hp, 4880);
  e.hp = 12;
  h.run(0.1);
  assert.equal(e.alive, false);
});

test('R3 knight bounty travels farther each second and caps at 25 layers', () => {
  const card = V.choices.cards.bounty.find(c => c.effectId === 'enemyeffect_17_4');
  const h = fight();
  h.step();
  const e = h.spawn(card.enemyKey, { route: knightRoute, tag: 'bounty' });
  const start = e.x;
  h.run(1);
  const first = e.x;
  h.run(1);
  assert.ok(Math.abs(start - first - 0.15625) < 1e-6);
  assert.ok(Math.abs(first - e.x - 0.28125) < 1e-6);
  // Half speed keeps the knight on the short fixture lane past the last trigger.
  const capped = h.spawn(KNIGHT, { route: knightRoute, mods: { speedMul: 0.5 } });
  h.run(13);
  assert.equal(capped.s.moveSpeed, 0.125 * (1 + 25 * 0.5));
});

test('stun and bind clear the knight charge and restart its half-second timer', () => {
  for (const status of ['stun', 'bind']) {
    const h = fight();
    h.step();
    const e = h.spawn(KNIGHT, { route: knightRoute });
    h.run(1.8);
    h.b.applyStatus(e, status, { duration: 1 });
    h.run(1.3);
    assert.equal(e.s.moveSpeed, 0.25);
    h.run(0.3);
    assert.equal(e.s.moveSpeed, 0.375);
  }
});

test('knight stops stacking on contact and adds speed × 550 arts damage only on the first attack', () => {
  const h = fight({ units: [{ chessId: 't_one', row: 9, col: 7 }], captureNoisy: true, hooks: ['damaged'] });
  h.step();
  const e = h.spawn(KNIGHT, { route: knightRoute });
  assert.ok(h.runUntil(() => e.blockedBy, 12));
  const speed = e.s.moveSpeed;
  assert.ok(speed > 0.25);
  const hits = () => h.hooksOf('damaged').filter(c => c.source === e);
  assert.ok(h.runUntil(() => e.stats.attacks >= 1, 2));
  assert.deepEqual(hits().map(c => c.amount).sort((a, b) => a - b), [400, speed * 550]);
  assert.ok(hits().every(c => c.dmg.type === 'arts' && c.dmg.isAttack));
  assert.equal(e.s.moveSpeed, 0.25);
  assert.ok(h.runUntil(() => e.stats.attacks >= 2, 6));
  assert.deepEqual(hits().slice(2).map(c => c.amount), [400]);
});

test('stunning a blocked knight during wind-up cancels the charged hit', () => {
  const h = fight({ units: [{ chessId: 't_one', row: 9, col: 7 }], captureNoisy: true, hooks: ['damaged'] });
  h.step();
  const e = h.spawn(KNIGHT, { route: knightRoute });
  assert.ok(h.runUntil(() => e.blockedBy, 12));
  h.b.applyStatus(e, 'stun', { duration: 1 });
  assert.ok(h.runUntil(() => e.stats.attacks >= 1, 4));
  assert.deepEqual(h.hooksOf('damaged').filter(c => c.source === e).map(c => c.amount), [400]);
});

function bond(count, layers = 0) {
  return { count, active: true, tier: count >= 6 ? 2 : 1, layers };
}

function piece(id, bonds, o = {}) {
  const rec = chessRec({
    id, bonds, profession: 'WARRIOR', skill: null,
    stats: { atk: 500, def: 0, maxHp: 2000, bat: 100, res: 0 },
  });
  return { rec, place: { chessId: id, row: o.row ?? 10, col: o.col ?? 4 } };
}

function bondFight(t, spec) {
  const chess = { ...V.chess };
  for (const p of spec.pieces) chess[p.rec.chessId] = p.rec;
  let bonds = V.bonds;
  if (spec.effectId) {
    const id = spec.bondId;
    bonds = { ...V.bonds, [id]: { ...V.bonds[id], effectId: spec.effectId } };
  }
  const data = {
    ...V, chess, bonds,
    enemies: { ...V.enemies, reg_tank: enemyRec({ key: 'reg_tank', hp: 1e7, def: 0, res: 0, atk: 0, speed: 0 }) },
  };
  setGameData(data);
  t.after(() => setGameData(null));
  return makeBattle({
    seed: 1, data, timeLimit: 40, autoFinish: false,
    players: [{
      playerId: 'p1', seat: 0, side: 'L', colOffset: 0, bonds: spec.bonds,
      units: spec.pieces.map((p, i) => ({ uid: i + 1, kind: 'chess', ...p.place })),
    }],
    logger: QUIET,
  });
}

test('乌萨斯突击者队长 takes block weight 2 and the escort override raises maxHp to 24000', () => {
  assert.equal(V.enemies[UCOMMD].stats.blockCnt, 1);
  assert.equal(V.enemies[UCOMMD].stats.maxHp, 10000);
  assert.equal(typeof REGULATION_KITS[UCOMMD], 'function');
  const names = Object.values(V.enemies).map((e) => e.name || '');
  assert.equal(names.some((n) => n.includes('平民') || n.includes('塔露拉')), false);

  const blocked = (chessId) => {
    const h = fight({ units: [{ chessId, row: 9, col: 6 }] });
    h.step(1);
    const e = h.spawn(UCOMMD, { pos: [9, 6], route: waitAt(9, 6) });
    assert.equal(e.blockWeight, 2);
    h.run(0.2);
    return e.blockedBy && e.blockedBy.defId;
  };
  assert.equal(blocked('t_one'), null);
  assert.equal(blocked('t_two'), 't_two');

  for (const id of ['act3autochess_h07_08', 'act3autochess_h07_08_s', 'act3autochess_h08_04', 'act3autochess_h08_04_s']) {
    const h = fight({ setup(b) { b.enemyOverrides = V.waves[id].overrides; } });
    const e = h.spawn(UCOMMD, { pos: [9, 8], route: waitAt(9, 8) });
    assert.equal(e.s.maxHp, 24000, id);
    assert.equal(e.hp, 24000, id);
  }
});

test('联合政府军犬pro is a plain fast melee; the removed escorts are gone from the 下半 tables', () => {
  const dog = V.enemies[POG];
  assert.equal(dog.stats.moveSpeed, 1.9);
  assert.equal(dog.applyWay, 'MELEE');
  assert.deepEqual(dog.tags, ['infection']);
  assert.equal(dog.skills.length, 0);
  assert.equal(REGULATION_KITS[POG], undefined);
  const h = fight();
  const e = h.spawn(POG, { pos: [9, 10], route: { motion: 'WALK', start: [9, 10], end: [9, 2], steps: [{ t: 'move', p: [9, 8] }] } });
  assert.equal(e.blockWeight, 1);
  assert.equal(e.motion, 'WALK');
  h.run(0.5);
  assert.ok(e.x < 10, 'it walks');
  assert.equal(h.b.errors.length, 0);

  for (const key of ['enemy_10163_mnctur_2', 'enemy_10196_ubba_2', 'enemy_1405_boomer_2']) {
    assert.equal(V.enemies[key], undefined, key);
    assert.ok(V31.enemies[key], `${key} stays on the 上半 table`);
  }
  const text = JSON.stringify({ factions: V.factions, waves: V.waves });
  assert.equal(text.includes('enemy_10163_mnctur_2'), false);
  assert.equal(text.includes('enemy_10196_ubba_2'), false);
  assert.equal(text.includes('enemy_1405_boomer_2'), false);
  assert.equal(text.includes(UCOMMD), true);
  assert.equal(text.includes(POG), true);
});

test('weight 0 keeps 左手 and 魂灵法骸 out of the draw; 魂灵法骸 moves to the second half', () => {
  const gd = new GameData(V, 'mode_multi_hard');
  assert.equal(V.factions.entries.enemy_1104_lfkght_3.weight, 0);
  assert.equal(V.factions.entries.enemy_1431_lrmzrd_2.weight, 0);
  assert.equal(V.factions.entries.enemy_1431_lrmzrd.firstHalf, false);
  for (const row of Object.values(V.factions.entries)) {
    const attached = [...(row.N || []), ...(row.E || [])].map((x) => (typeof x === 'string' ? x : x && x.key));
    assert.equal(attached.includes('enemy_1104_lfkght_3'), false, row.key);
    assert.equal(attached.includes('enemy_1431_lrmzrd_2'), false, row.key);
  }
  let wizard = 0;
  for (let i = 0; i < 400; i++) {
    const late = pickRoundEntry(gd, createRng(i + 11), 'REBORN', 8);
    assert.notEqual(late && late.key, 'enemy_1104_lfkght_3');
    const early = pickRoundEntry(gd, createRng(i + 900), 'CRITIC', 1);
    assert.notEqual(early && early.key, 'enemy_1431_lrmzrd');
    assert.notEqual(early && early.key, 'enemy_1431_lrmzrd_2');
    const second = pickRoundEntry(gd, createRng(i + 1700), 'CRITIC', 8);
    assert.notEqual(second && second.key, 'enemy_1431_lrmzrd_2');
    if (second && second.key === 'enemy_1431_lrmzrd') wizard++;
  }
  assert.ok(wizard > 0, '魂灵法骸 is in the second-half critic draw');
});

test('战场#09 and #12 weight 10 is what the match draw uses', () => {
  assert.equal(V.stages.act3autochess_m09.weight, 10);
  assert.equal(V.stages.act3autochess_m12.weight, 10);
  assert.equal(V31.stages.act3autochess_m09.weight, 50);
  const gd = new GameData(V, 'mode_multi_hard');
  const N = 2000;
  const count = new Map();
  for (let i = 0; i < N; i++) {
    const id = setupMatchWaves(gd, createRng(i + 3)).stageId;
    count.set(id, (count.get(id) || 0) + 1);
  }
  assert.ok(count.get('act3autochess_m09') < 120, `m09 ${count.get('act3autochess_m09')}`);
  assert.ok(count.get('act3autochess_m12') < 120, `m12 ${count.get('act3autochess_m12')}`);
  assert.ok(count.get('act3autochess_m02') > 180, `m02 ${count.get('act3autochess_m02')}`);
});

test('leader pools read bloodByMode, including a 规程等级 whose pool is not the difficulty bloodPoint', () => {
  const gd = new GameData(V, 'mode_single_10');
  assert.equal(gd.difficulty, 'HARD');
  assert.equal(gd.boss('boss_2').bloodPoint.HARD, 1215000);
  assert.equal(gd.boss('boss_2').bloodByMode.mode_single_10, 729000);
  assert.equal(gd.bossPoolHp('boss_2', 1), 729000);
  assert.notEqual(new GameData(V31, 'mode_single_10').bossPoolHp('boss_2', 1), 729000);
});

test('a stronger 下半 enemy replaces fewer placeholder copies', () => {
  const tpl = 'enemy_1422_lrsldr';
  const key = 'enemy_1005_yokai_2';
  assert.equal(V.enemies[key].be, 5957);
  assert.equal(V.enemies[key].beFactor, 0.47);
  assert.equal(V31.enemies[key].be, 4000);
  const next = replacedCount(new GameData(V, 'mode_multi_hard'), tpl, 1, key);
  const prev = replacedCount(new GameData(V31, 'mode_multi_hard'), tpl, 1, key);
  assert.equal(prev, 2);
  assert.equal(next, 1);
});

test('一个小节 bleeds 15% of maxHp per second; the giant uses stackStep 1 and block 5', (t) => {
  assert.equal(V.enemies[NOTE].talents.bb['Bleeding.hp_ratio'], 0.15);
  assert.equal(V.enemies['enemy_9026_acltm'].talents.bb['Bleeding.hp_ratio'], 0.15);
  assert.equal(V31.enemies[NOTE].talents.bb['Bleeding.hp_ratio'], 0.1);
  const noteHp = V.enemies[NOTE].stats.maxHp;
  const h = bondFight(t, {
    bonds: { lethaniaShip: bond(3, 0) },
    pieces: [piece('reg_le', ['lethaniaShip'])],
  });
  h.step();
  const tank = h.spawn('reg_tank', { pos: [10, 8] });
  h.b.dealDamage({ source: h.unit('reg_le'), target: tank, amount: 1e9, type: 'true' });
  const note = h.b.allyUnits.find((u) => u.defId === NOTE && u.alive);
  assert.ok(note);
  assert.equal(note.s.maxHp, noteHp);
  h.run(1.1);
  assert.ok(Math.abs(note.hp - (noteHp - noteHp * 0.15)) < 0.05, `bleed left ${note.hp}`);

  const tb = V.enemies[GIANT].talents.bb;
  assert.equal(tb['BondBuff.stackStep'], 1);
  assert.equal(tb['BlockEnemy.block_cnt'], 5);
  assert.equal(V.enemies[GIANT].stats.atk, 1500);
  assert.equal(V.enemies[GIANT].stats.maxHp, 33000);
  assert.equal(V.enemies[GIANT].skills[1].spCost, 14);
  // The live 下半 bond is the cold wind and summons no giant. The giant's new blackboard
  // still applies when the effect id is bondeffect_kjerag_2 (the 上半 default).
  assert.equal(V.bonds.kjeragShip.effectId, 'bondeffect_kjerag');
  const g = bondFight(t, {
    bondId: 'kjeragShip',
    effectId: 'bondeffect_kjerag_2',
    bonds: { kjeragShip: bond(6, 3) },
    pieces: [piece('reg_kj', ['kjeragShip'])],
  });
  g.step();
  const giant = g.b.allyUnits.find((u) => u.defId === GIANT && u.alive);
  assert.ok(giant);
  assert.equal(giant.s.blockCnt, 5);
  assert.ok(Math.abs(giant.s.atk - 2295) < 0.05, giant.s.atk);
  assert.ok(Math.abs(giant.s.maxHp - 34980) < 0.05, giant.s.maxHp);
});

test('饲育者 with prob1 0 never summons the first child; 近卫 shots use atk_scale 0.4', () => {
  assert.equal(V.enemies.enemy_1437_dsfull.talents.bb['0.prob1'], 0);
  assert.equal(V31.enemies.enemy_1437_dsfull.talents.bb['0.prob1'], 0.2);
  for (let i = 0; i < 24; i++) {
    const h = fight({ seed: i + 1 });
    const e = h.spawn('enemy_1437_dsfull', { pos: [9, 8], route: waitAt(9, 8) });
    h.b.kill(e, null);
    const kids = h.enemies().map((k) => k.defId);
    assert.equal(kids.includes('enemy_1434_dsshel'), false, `seed ${i}`);
    assert.equal(kids.length, 1, `seed ${i} ${kids}`);
  }

  const h = fight({ units: [{ chessId: 't_gun', row: 9, col: 9 }] });
  h.step(1);
  const gun = h.unit('t_gun');
  const hp = gun.hp;
  h.spawn('enemy_1409_bdguad_2', { pos: [9, 8], route: waitAt(9, 8) });
  assert.equal(h.runUntil(() => gun.hp < hp, 4), true);
  assert.ok(Math.abs(hp - gun.hp - 520) < 0.05, hp - gun.hp);
});

test('聚焦魂灵残迹 laser uses the 下半 atk_scale 0.2', () => {
  assert.equal(V.enemies.enemy_1429_lrwzrd.skills[0].bb.atk_scale, 0.2);
  assert.equal(V.enemies.enemy_1429_lrwzrd.skills[0].bb.atk_step, 0.2);
  assert.equal(V31.enemies.enemy_1429_lrwzrd.skills[0].bb.atk_scale, 0.4);
  const h = fight({ units: [{ chessId: 't_gun', row: 9, col: 9 }] });
  h.step(1);
  const gun = h.unit('t_gun');
  const hp = gun.hp;
  h.spawn('enemy_1429_lrwzrd', { pos: [9, 8], route: waitAt(9, 8) });
  h.spawn('enemy_1428_lrsoul', { pos: [9, 7], route: waitAt(9, 7) });
  assert.equal(h.runUntil(() => gun.hp < hp, 4), true);
  // atk 400 × scale 0.2 × (1 + min(step 0.2, ladder 0.25))
  assert.ok(Math.abs(hp - gun.hp - 96) < 0.05, hp - gun.hp);
});

test('大君之赐 chain jump uses atk_scale 0.6', () => {
  assert.equal(V.enemies.enemy_1225_dkmage.talents.bb['epdamage.attack@chain.atk_scale'], 0.6);
  assert.equal(V.enemies.enemy_1225_dkmage_2.talents.bb['epdamage.attack@chain.atk_scale'], 0.6);
  assert.equal(V31.enemies.enemy_1225_dkmage.talents.bb['epdamage.attack@chain.atk_scale'], 0.85);
  const h = fight({
    units: [
      { chessId: 't_gun', row: 9, col: 7, uid: 1 },
      { chessId: 't_gun', row: 10, col: 8, uid: 2 },
    ],
  });
  h.step(1);
  const near = h.allies().find((u) => u.uid === 1);
  const far = h.allies().find((u) => u.uid === 2);
  const nearHp = near.hp;
  const farHp = far.hp;
  h.spawn('enemy_1225_dkmage', { pos: [9, 6], route: waitAt(9, 6) });
  assert.equal(h.runUntil(() => near.hp < nearHp && far.hp < farHp, 8), true);
  // atk 420 on the locked operator, then one jump at ×0.6. Both stand inside the 2.2 radius, so which
  // one is locked is the attack picker; the two losses are the full hit and the chain.
  const losses = [nearHp - near.hp, farHp - far.hp].sort((a, b) => a - b);
  assert.ok(Math.abs(losses[0] - 252) < 0.05, losses.join(','));
  assert.ok(Math.abs(losses[1] - 420) < 0.05, losses.join(','));
});

test('铳 / 鳍 / 矩兽 patrols stay on the lower checkpoints, and 铳 attack range follows the wave override', () => {
  const id = 'act3autochess_h07_11';
  const next = V.waves[id].extraRoutes[4];
  const prev = V31.waves[id].extraRoutes[4];
  assert.deepEqual(prev.checkpoints[0], [5, 11]);
  assert.deepEqual(next.start, [3, 10]);
  assert.deepEqual(next.checkpoints, [[2, 11], [2, 17]]);
  assert.deepEqual(next.end, [2, 18]);
  for (const tpl of ['act3autochess_h07_02', 'act3autochess_h07_10', 'act3autochess_h08_02', 'act3autochess_h08_06']) {
    const cps = V.waves[tpl].extraRoutes[4].checkpoints;
    assert.ok(cps.every((p) => p[0] <= 2), `${tpl} ${JSON.stringify(cps)}`);
  }

  const h = fight({ kind: 'boss', timeLimit: 8 });
  const e = h.spawn(POG, { pos: next.start, route: next });
  let maxY = e.y;
  while (h.b.time < 2.5 && e.alive) {
    h.step(1);
    if (e.y > maxY) maxY = e.y;
  }
  assert.ok(maxY <= 3.05, `climbed to row ${maxY}`);
  assert.ok(e.x !== next.start[1] || e.y !== next.start[0], 'left the start');
  assert.equal(h.b.errors.length, 0);

  const gun = fight({ setup(b) { b.enemyOverrides = V.waves.act3autochess_h07_02.overrides; } });
  const achunt = gun.spawn('enemy_9017_achunt', { pos: [9, 8], route: waitAt(9, 8) });
  assert.equal(achunt.base.rangeRadius, 0.8);
  assert.equal(V.enemies.enemy_9017_achunt.stats.rangeRadius, 2);
});
