// SoulLink with unlinked deaths (rules.linkedDeaths = false, web/lib/run.mjs): one player's Pokémon dying leaves the
// partners' Pokémon from the same area alive. The death is the player's own encounter's (`enc:<area>:<slot>`.dead);
// the area is dead only once every player's Pokémon there died. Linked deaths (the default) stay as they were.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const ROOT = new URL('../', import.meta.url).href;
registerHooks({
  resolve(spec, ctx, next) {
    return spec.startsWith('/shared/') ? next(ROOT + spec.slice(1), ctx) : next(spec, ctx);
  },
});
const { RunDoc } = await import('../web/lib/doc.mjs');
const R = await import('../web/lib/run.mjs');
const { rulesWithDefaults } = await import('../shared/rules.mjs');
const { SOULLINK_RULE_KEYS, soulLinkDefaults } = await import('../shared/hostrules.mjs');

const HG = { id: 'run1', game: { code: 'IPKE', system: 'nds' } };
const PAIR = { ...HG, players: { p1: { name: 'Lou' }, p2: { name: 'Robin' } } };
const TRIO = { ...HG, players: { p1: { name: 'Lou' }, p2: { name: 'Robin' }, p3: { name: 'Kai' } } };

function mkDoc(rules) {
  const d = new RunDoc('t');
  d.by = 'a';
  d._persistSoon = () => {};
  if (rules) d.set('rules', rules);
  return d;
}
let clock = Date.now();
const at = (fn) => {
  const real = Date.now;
  clock += 1000;
  Date.now = () => clock;
  try {
    return fn();
  } finally {
    Date.now = real;
  }
};
const catchOn = (d, m, area, slots, species = 16) => {
  for (const s of slots) R.setEncounter(d, m, area, s, { outcome: 'caught', species, level: 5 }, { quiet: true });
};
const die = (d, m, area, slot) => at(() => R.markDead(d, m, area, { slot }));

test('the rule: on by default (a SoulLink stays linked), host-signed, its own wizard default', () => {
  assert.equal(rulesWithDefaults({}, 'soullink').linkedDeaths, true);
  assert.ok(SOULLINK_RULE_KEYS.includes('linkedDeaths'));
  assert.equal(soulLinkDefaults().linkedDeaths, true);
});

test('linked deaths (the default): one death kills the whole group, as before', () => {
  const d = mkDoc();
  catchOn(d, PAIR, 'r1', ['p1', 'p2']);
  assert.equal(die(d, PAIR, 'r1', 'p1'), true);
  assert.equal(R.pairState(d, 'r1', PAIR).state, 'dead');
  assert.equal(R.slotDead(d, 'r1', 'p2'), true, 'the partner’s Pokémon died with it');
});

test('unlinked: only the player’s own Pokémon dies; the area dies once all of them did', () => {
  const d = mkDoc({ linkedDeaths: false });
  catchOn(d, TRIO, 'r1', ['p1', 'p2', 'p3']);
  assert.equal(die(d, TRIO, 'r1', 'p1'), true);
  assert.equal(R.slotDead(d, 'r1', 'p1'), true);
  assert.equal(R.slotDead(d, 'r1', 'p2'), false, 'the partner’s Pokémon lives');
  assert.notEqual(R.pairState(d, 'r1', TRIO).state, 'dead');
  assert.equal(d.get('pair:r1', null)?.state === 'dead', false, 'no area death record yet');
  assert.equal(die(d, TRIO, 'r1', 'p1'), false, 'dead already');
  assert.equal(R.encounter(d, 'r1', 'p1').dead, true);
  assert.ok(R.encounter(d, 'r1', 'p1').diedAt > 0);
  die(d, TRIO, 'r1', 'p2');
  assert.notEqual(R.pairState(d, 'r1', TRIO).state, 'dead');
  die(d, TRIO, 'r1', 'p3');
  assert.equal(R.pairState(d, 'r1', TRIO).state, 'dead', 'everyone’s Pokémon there died');
  assert.equal(d.get('pair:r1').unlinked, true);
});

test('unlinked: undoing a death revives only that player’s Pokémon', () => {
  const d = mkDoc({ linkedDeaths: false });
  catchOn(d, PAIR, 'r1', ['p1', 'p2']);
  die(d, PAIR, 'r1', 'p1');
  die(d, PAIR, 'r1', 'p2');
  assert.equal(R.pairState(d, 'r1', PAIR).state, 'dead');
  R.revive(d, 'r1', PAIR, 'p2');
  assert.equal(R.slotDead(d, 'r1', 'p2'), false);
  assert.equal(R.slotDead(d, 'r1', 'p1'), true, 'the other death stands');
  assert.notEqual(R.pairState(d, 'r1', PAIR).state, 'dead');
});

test('unlinked: live tracking still records a player’s own death after a partner’s in the same area', () => {
  const d = mkDoc({ linkedDeaths: false, blackout: 'off' });
  const mon = (o = {}) => ({ key: 'k1', species: 152, nickname: 'CHIKO', level: 5, hp: 20, maxHp: 20, metLocation: 126, metLevel: 5, ...o });
  const pidgey = (o = {}) => mon({ key: 'k2', species: 16, nickname: 'PIDGE', metLocation: 177, level: 3, metLevel: 3, ...o });
  R.applySnapshot(d, PAIR, 4, 'p1', { source: 'live', party: [mon(), pidgey()] });
  const area = Object.keys(d.scan('enc:')).map((k) => k.split(':')[0]).find((a) => R.encounter(d, a, 'p1')?.species === 16);
  assert.ok(area, 'the Pidgey was filed');
  R.setEncounter(d, PAIR, area, 'p2', { outcome: 'caught', species: 19, level: 3 }, { quiet: true });
  die(d, PAIR, area, 'p2');
  const res = at(() => R.applySnapshot(d, PAIR, 4, 'p1', { source: 'live', party: [mon(), pidgey({ hp: 0 })] }));
  assert.deepEqual(res.deaths, [area]);
  assert.equal(R.slotDead(d, area, 'p1'), true);
  assert.equal(R.pairState(d, area, PAIR).state, 'dead', 'now both died');
});

test('unlinked: a partner’s dead Pokémon does not count toward the player’s wipe', () => {
  const d = mkDoc({ linkedDeaths: false });
  const pidgey = (o = {}) => ({ key: 'k2', species: 16, nickname: 'PIDGE', level: 3, hp: 12, maxHp: 12, metLocation: 177, metLevel: 3, ...o });
  R.applySnapshot(d, PAIR, 4, 'p1', { source: 'live', party: [pidgey()] });
  const area = Object.keys(d.scan('enc:')).map((k) => k.split(':')[0]).find((a) => R.encounter(d, a, 'p1')?.species === 16);
  R.setEncounter(d, PAIR, area, 'p2', { outcome: 'caught', species: 19, level: 3 }, { quiet: true });
  die(d, PAIR, area, 'p2');
  assert.equal(R.wipedSlot(d, PAIR), null, 'p1’s Pidgey is alive and well');
});

test('unlinked: lives count each player’s death once', () => {
  const d = mkDoc({ linkedDeaths: false, lives: 5, livesPool: 'shared' });
  catchOn(d, PAIR, 'r1', ['p1', 'p2']);
  die(d, PAIR, 'r1', 'p1');
  assert.equal(R.lives(d, PAIR).pools.all.used, 1);
  die(d, PAIR, 'r1', 'p2');
  assert.equal(R.lives(d, PAIR).pools.all.used, 2, 'two Pokémon died – not three');
  R.revive(d, 'r1', PAIR, 'p1');
  assert.equal(R.lives(d, PAIR).pools.all.used, 1);
});
