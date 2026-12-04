// Community section: the pure helpers behind the views (web/lib/hubview.mjs) – reactions, message grouping, who may
// write, lobby seats and times, the setup step and route parameters.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import {
  toggleReaction, shownReactions, durationText, tzLabel, messageRows, sortChannels, unreadChannels, writeBlock, seatsOf,
  reliabilityText, whenText, isTonight, endsIn, canShare, setupStep, rulesUrl, termsUrl, legalLinks, tabOf, jsonParam, byNewest,
  TABS, SHOWN_TABS, shownTab,
} from '../web/lib/hubview.mjs';

test('a reaction toggles on and off, never below zero, unknown ones are ignored', () => {
  const on = toggleReaction({ gg: 2 }, [], 'gg');
  assert.deepEqual(on, { reactions: { gg: 3 }, my_reactions: ['gg'] });
  const off = toggleReaction(on.reactions, on.my_reactions, 'gg');
  assert.deepEqual(off, { reactions: { gg: 2 }, my_reactions: [] });
  assert.deepEqual(toggleReaction({ f: 0 }, ['f'], 'f').reactions.f, 0);
  assert.deepEqual(toggleReaction({ gg: 1 }, [], 'poop'), { reactions: { gg: 1 }, my_reactions: [] });
  assert.deepEqual(shownReactions({ heart: 1, gg: 0, f: 2 }, ['wow']), ['f', 'heart', 'wow']);
});

test('durations and time zones read like people write them', () => {
  assert.equal(durationText(40), '40 min');
  assert.equal(durationText(120), '2 h');
  assert.equal(durationText(2472), '41 h 12 min');
  assert.equal(durationText(-5), '0 min');
  assert.equal(tzLabel(0), 'UTC');
  assert.equal(tzLabel(60), 'UTC+1');
  assert.equal(tzLabel(-330), 'UTC−5:30');
});

test('messages group by author within 5 minutes, with a divider per day', () => {
  const now = new Date('2026-12-03T20:00:00');
  const a = { author: { kind: 'app', user: { id: 'u1', name: 'Mika' } } };
  const b = { author: { kind: 'discord', name: 'Rin' } };
  const rows = messageRows([
    { id: '1', at: '2026-12-02T21:00:00', ...a },
    { id: '2', at: '2026-12-03T18:00:00', ...a },
    { id: '3', at: '2026-12-03T18:03:00', ...a },
    { id: '4', at: '2026-12-03T18:20:00', ...a },
    { id: '5', at: '2026-12-03T18:21:00', ...b },
    { id: '6', at: '2026-12-03T18:22:00', ...b, state: 'removed' },
    { id: '7', at: '2026-12-03T18:23:00', ...b, reply_to: { id: '5' } },
  ], now);
  assert.deepEqual(rows.map((r) => (r.day ? `[${r.day}]` : `${r.msg.id}${r.cont ? '+' : ''}`)), ['[Yesterday]', '1', '[Today]', '2', '3+', '4', '5', '6', '7']);
});

test('channels: fixed order, unread count skips lfg', () => {
  const list = [{ key: 'lfg', name: 'lfg', kind: 'lfg', unread: 9 }, { key: 'zzz', name: 'zzz', unread: 1 }, { key: 'help', name: 'help', unread: 0 }, { key: 'general', name: 'general', unread: 3 }];
  assert.deepEqual(sortChannels(list).map((c) => c.key), ['general', 'help', 'lfg', 'zzz']);
  assert.equal(unreadChannels(list), 2);
});

test('who may write: lfg has no chat, a down bridge is read-only, then the server’s reason', () => {
  assert.equal(writeBlock({ channel: { kind: 'lfg' } }), 'lfg');
  assert.equal(writeBlock({ channel: { kind: 'chat' }, bridge: 'down' }), 'bridge');
  assert.equal(writeBlock({ channel: { kind: 'chat' }, posting: { code: 'hub_setup_required' } }), 'setup');
  assert.equal(writeBlock({ channel: { kind: 'chat' }, posting: { code: 'hub_muted' } }), 'muted');
  assert.equal(writeBlock({ channel: { kind: 'chat' }, posting: { code: 'discord_required' } }), 'discord');
  assert.equal(writeBlock({ channel: { kind: 'chat' }, posting: { ok: true } }), null);
});

test('lobby seats stay within 2–4 and the host always counts', () => {
  assert.deepEqual(seatsOf({ seats: 3, taken: 1 }), { seats: 3, taken: 1, free: 2 });
  assert.deepEqual(seatsOf({ seats: 9, taken: 0 }), { seats: 4, taken: 1, free: 3 });
  assert.deepEqual(seatsOf({ seats: 2, taken: 5 }), { seats: 2, taken: 2, free: 0 });
  assert.equal(reliabilityText(null), null);
  assert.equal(reliabilityText({ total: 0, finished: 0 }), null);
  assert.equal(reliabilityText({ total: 11, finished: 9 }), '9 of 11 finished');
});

test('when a lobby plays', () => {
  const now = new Date('2026-12-03T15:00:00');
  const at = (h, d = 3) => new Date(2026, 11, d, h, 0).toISOString();
  assert.match(whenText({ start_at: at(19) }, now), /^Tonight /);
  assert.match(whenText({ start_at: at(11) }, now), /^Today /);
  assert.match(whenText({ start_at: at(19, 4), repeat_days: [2, 4] }, now), /^Tomorrow .* · then Tue & Thu$/);
  assert.equal(whenText({ repeat_days: [6] }, now), 'Sat');
  assert.equal(whenText({}, now), 'Whenever fits');
  assert.equal(isTonight(at(23), now), true);
  assert.equal(isTonight(new Date(2026, 11, 4, 3, 30).toISOString(), now), true);
  assert.equal(isTonight(new Date(2026, 11, 4, 12).toISOString(), now), false);
});

test('time left until the weekly challenge ends', () => {
  const now = Date.parse('2026-12-03T12:00:00Z');
  assert.equal(endsIn('2026-12-07T18:30:00Z', now), '4 d 6 h');
  assert.equal(endsIn('2026-12-03T17:20:00Z', now), '5 h 20 min');
  assert.equal(endsIn('2026-12-03T12:30:00Z', now), '30 min');
  assert.equal(endsIn('2026-12-03T12:03:00Z', now), 'a few minutes');
  assert.equal(endsIn('2026-12-03T11:00:00Z', now), '');
  assert.equal(endsIn('nonsense', now), '');
});

test('setup, sharing and the rules page', () => {
  assert.equal(setupStep(null), 'age');
  assert.equal(setupStep({ age_band: '13_15' }), 'rules');
  assert.equal(setupStep({ age_band: '16_plus', rules_accepted: true }), null);
  assert.equal(canShare('13_15', 'public'), false);
  assert.equal(canShare('13_15', 'friends'), true);
  assert.equal(canShare('16_plus', 'public'), true);
  // Z2: the pages that exist (the old community-rules / gemeinschaftsregeln links were 404s)
  assert.equal(rulesUrl('de'), 'https://souldew.app/de/hub-rules.html');
  assert.equal(rulesUrl('fr'), 'https://souldew.app/hub-rules.html');
  assert.equal(termsUrl('de'), 'https://souldew.app/de/nutzungsbedingungen.html');
  assert.equal(termsUrl('en'), 'https://souldew.app/terms.html');
  assert.deepEqual(Object.keys(legalLinks('en')), ['imprint', 'privacy', 'terms', 'rules', 'notice']);
  assert.equal(legalLinks('de').notice, 'https://souldew.app/de/hub-rules.html#notice');
  // every linked page is in the website folder (no 404 on release)
  for (const lang of ['en', 'de']) {
    for (const u of Object.values(legalLinks(lang))) {
      const file = new URL(`../site/${new URL(u).pathname.replace(/^\//, '')}`, import.meta.url);
      assert.ok(existsSync(file), u);
    }
  }
});

test('route parameters: tabs and the JSON prefill FindPartner hands over', () => {
  assert.equal(tabOf('players'), 'players');
  assert.equal(tabOf('nope'), 'home');
  // the bar (hub-v2): five tabs, the feed folded into Home – still routable, and it lights Home
  assert.deepEqual(SHOWN_TABS, ['home', 'players', 'channels', 'templates', 'hof']);
  assert.ok(SHOWN_TABS.every((x) => TABS.includes(x)));
  assert.equal(tabOf('feed'), 'feed');
  assert.equal(shownTab('feed'), 'home');
  assert.equal(shownTab('hof'), 'hof');
  assert.equal(shownTab(tabOf('nope')), 'home');
  assert.deepEqual(jsonParam('{"game_id":"pokemon-emerald","mode":"soullink"}'), { game_id: 'pokemon-emerald', mode: 'soullink' });
  assert.deepEqual(jsonParam({ a: 1 }), { a: 1 });
  assert.equal(jsonParam('[1,2]'), null);
  assert.equal(jsonParam('{broken'), null);
  assert.equal(jsonParam('1'), null);
  assert.deepEqual(byNewest([{ id: 'a', ended_at: '2026-01-01' }, { id: 'b', ended_at: '2026-03-01' }]).map((r) => r.id), ['b', 'a']);
});
