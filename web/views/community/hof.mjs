// Community › Hall of Fame: the newest champions and the week's (friends', all-time) finished runs – say GG; the
// Graveyard of shared runs – pay respects (F); and the weekly challenge with its leaderboard (results come from the
// runs themselves). Only runs whose owners share them show up.
import { html, useState, useMemo } from '/vendor/htm-preact.mjs';
import { useApp } from '../../lib/ui.mjs';
import { t, ago } from '../../lib/i18n.mjs';
import { catalog } from '../../lib/data.mjs';
import { useFriends } from '../../lib/account.mjs';
import { useHub, withQuery } from '../../lib/hubapi.mjs';
import { durationText, modeName, resultText, byNewest } from '../../lib/hubview.mjs';
import { HubIcon, Head, MonSprite, HubAvatar, ReactionBar, RunCard, TemplateTag, gameLabel, nameOf, crewText, runHeadline } from './parts.mjs';
import { HubState, Empty } from './states.mjs';
import { ChallengeCard } from './home.mjs';

const SUBS = () => [['hof', t('hub.tab.hof', 'Hall of Fame')], ['graves', t('hub.gy.title', 'Graveyard')], ['challenge', t('hub.ch.title', 'Weekly challenge')]];

/** The newest champions (the LCD hero) – say GG right there. */
function Hero({ run }) {
  return html`<section class="lcd-card hb-hero" aria-label=${t('hub.hof.newest', 'Newest champions')}>
    <div class="row tight"><span class="led on" aria-hidden="true"></span><span class="px lcd-live">${t('hub.hof.newestCaps', 'NEWEST CHAMPIONS')}</span><span class="spacer"></span><span class="small">${run.ended_at ? ago(Date.parse(run.ended_at)) : ''}</span></div>
    <h2>${runHeadline(run)} – ${modeName(run.mode)}</h2>
    <div class="hb-team">${(run.team || []).slice(0, 6).map((m) => html`<${MonSprite} dex=${m.dex} form=${m.form} shiny=${m.shiny} size=${56} title=${m.nick || ''} />`)}</div>
    <div class="hb-hero-meta"><span><${HubIcon} name="clock" size=${12} />${durationText(run.duration_min)}</span><span><${HubIcon} name="grave" size=${12} />${t('hub.deathsN', '{count} death|{count} deaths', { count: run.deaths || 0 })}</span>
      ${(run.rules?.modes || []).map((m) => html`<span><${HubIcon} name="bolt" size=${12} />${m}</span>`)}<${TemplateTag} rules=${run.rules} /><span class="spacer"></span>
      <${ReactionBar} kind="run" id=${run.id} reactions=${run.reactions || {}} mine=${run.my_reactions || []} /></div>
  </section>`;
}

function HallOfFame() {
  const [scope, setScope] = useState('week');
  const [game, setGame] = useState('');
  const [mode, setMode] = useState('');
  const res = useHub(withQuery('/hof', { scope, game_id: game, mode }), { every: 120000 });
  const games = useMemo(() => (catalog().games || []).filter((g) => !g.variantOf), []);
  const runs = res.data?.runs || [];
  const newest = res.data?.newest;
  return html`<div class="stack-l">
    ${newest && html`<${Hero} run=${newest} />`}
    <div class="row hb-filters">
      <div class="seg small" role="radiogroup" aria-label=${t('hub.hof.when', 'Which runs')}>${[['week', t('hub.hof.week', 'This week')], ['friends', t('hub.hof.friends', 'Friends')], ['all', t('hub.hof.all', 'All time')]].map(([id, label]) => html`<button type="button" role="radio" aria-checked=${scope === id} class=${scope === id ? 'on' : ''} onClick=${() => setScope(id)}>${label}</button>`)}</div>
      <span class="spacer"></span>
      <select value=${game} aria-label=${t('hub.lb.game', 'Game')} onChange=${(e) => setGame(e.target.value)}><option value="">${t('hub.hof.allGames', 'All games')}</option>${games.map((g) => html`<option value=${g.id}>${gameLabel(g.id)}</option>`)}</select>
      <select value=${mode} aria-label=${t('hub.qs.mode', 'Mode')} onChange=${(e) => setMode(e.target.value)}><option value="">${t('hub.hof.allModes', 'SoulLink & Nuzlocke')}</option><option value="soullink">${modeName('soullink')}</option><option value="nuzlocke">${modeName('nuzlocke')}</option></select>
    </div>
    ${res.loading && !res.data ? html`<${HubState} />` : res.error && !res.data ? html`<${HubState} kind="error" error=${res.error} onRetry=${res.reload} />`
      : runs.length ? html`<div class="hb-hof-grid">${runs.map((r) => html`<${RunCard} key=${r.id} run=${r} compact />`)}</div>`
        : html`<${Empty} icon="crown" title=${t('hub.hof.none', 'No champions here yet')} text=${t('hub.hof.noneText', 'Finished runs show up when their owners share their chronicle.')} />`}
  </div>`;
}

/** The graves of shared runs: each fallen Pokémon with its run, and F to pay respects (on the run). */
function Graveyard() {
  const { navigate } = useApp();
  const [scope, setScope] = useState('week');
  const res = useHub(withQuery('/graveyard', { scope }), { every: 120000 });
  const runs = byNewest(res.data?.runs || []);
  const graves = runs.flatMap((r) => (r.graveyard || []).slice(-3).reverse().map((g, i) => ({ g, r, key: `${r.id}-${i}` })));
  const sorted = scope === 'respected' ? [...graves].sort((a, b) => (b.r.reactions?.f || 0) - (a.r.reactions?.f || 0)) : graves;
  const hero = sorted[0];
  return html`<div class="stack-l">
    ${hero && html`<section class="panel hb-gy-hero"><div class="grave"><${MonSprite} dex=${hero.g.dex} size=${96} /><span class="rip">R.I.P.</span></div>
      <div class="stack"><span class="hb-tagline">${t('hub.gy.week', 'Grave of the week')}</span><h2>${hero.g.nick || ''}</h2>
        <p class="muted hb-lede">${t('hub.gy.fell', 'Fell to {cause} – {where}, in {who}’s {game} {mode}.', { cause: hero.g.cause || '?', where: hero.g.where || '?', who: crewText(hero.r), game: gameLabel(hero.r.game_id, hero.r.game), mode: modeName(hero.r.mode) })}</p>
        <div class="row hb-respects"><${ReactionBar} kind="run" id=${hero.r.id} reactions=${hero.r.reactions || {}} mine=${hero.r.my_reactions || []} add=${false} only=${['f']} always=${['f']} />
          <span class="small muted">${hero.r.reactions?.f > 0 ? t('hub.gy.paidN', '{count} trainer paid respects|{count} trainers paid respects', { count: hero.r.reactions.f }) : t('hub.gy.first', 'Press F to pay respects')}</span></div></div></section>`}
    <div class="row hb-filters"><div class="seg small" role="radiogroup" aria-label=${t('hub.hof.when', 'Which runs')}>${[['week', t('hub.hof.week', 'This week')], ['friends', t('hub.hof.friends', 'Friends')], ['respected', t('hub.gy.respected', 'Most respected')]].map(([id, label]) => html`<button type="button" role="radio" aria-checked=${scope === id} class=${scope === id ? 'on' : ''} onClick=${() => setScope(id)}>${label}</button>`)}</div>
      <span class="spacer"></span><span class="small muted">${t('hub.gy.shared', 'Only runs whose owners share them')}</span></div>
    ${res.loading && !res.data ? html`<${HubState} />` : res.error && !res.data ? html`<${HubState} kind="error" error=${res.error} onRetry=${res.reload} />`
      : sorted.length ? html`<div class="hb-gy">${sorted.slice(hero ? 1 : 0).map(({ g, r, key }) => html`<div class="grave" key=${key}>
          <${MonSprite} dex=${g.dex} size=${56} /><b>${g.nick || ''}</b><span class="small">${[g.cause, g.where].filter(Boolean).join(', ')}</span>
          <span class="tiny faint">${[nameOf(r.owner), gameLabel(r.game_id, r.game)].filter(Boolean).join(' · ')}</span>
          <${ReactionBar} kind="run" id=${r.id} reactions=${r.reactions || {}} mine=${r.my_reactions || []} add=${false} only=${['f']} always=${['f']} /></div>`)}</div>`
        : html`<${Empty} icon="grave" title=${t('hub.gy.none', 'The graveyard is quiet')} text=${t('hub.gy.noneText', 'Fallen Pokémon of shared runs rest here.')}>
            <button type="button" class="btn small" onClick=${() => navigate('settings', { s: 'account' })}>${t('hub.gy.share', 'Share my runs')}</button><//>`}
  </div>`;
}

function ChallengePage() {
  const res = useHub('/challenge', { every: 120000 });
  const [who, setWho] = useState('all');
  const friends = useFriends(who === 'friends');
  const c = res.data?.challenge;
  if (res.loading && !res.data) return html`<${HubState} />`;
  if (res.error && !res.data) return html`<${HubState} kind="error" error=${res.error} onRetry=${res.reload} />`;
  if (!c) return html`<${Empty} icon="trophy" title=${t('hub.ch.none', 'A new challenge starts on Monday.')} />`;
  const ids = new Set((friends.data?.friends || []).map((f) => f.user?.id));
  const rows = (c.leaderboard || []).filter((r) => who === 'all' || (r.user && ids.has(r.user.id)));
  return html`<div class="stack-l">
    <${ChallengeCard} challenge=${c} mini />
    <section class="hb-sec"><${Head} title=${t('hub.ch.board', 'Leaderboard')}>
      <div class="seg small" role="radiogroup" aria-label=${t('hub.ch.whose', 'Whose results')}>${[['all', t('hub.ch.everyone', 'Everyone')], ['friends', t('hub.hof.friends', 'Friends')]].map(([id, label]) => html`<button type="button" role="radio" aria-checked=${who === id} class=${who === id ? 'on' : ''} onClick=${() => setWho(id)}>${label}</button>`)}</div><//>
      ${rows.length ? html`<div class="hb-table-wrap"><table class="hb-board"><thead><tr><th><span class="sr-only">${t('hub.ch.rank', 'Rank')}</span></th><th>${t('hub.ch.trainer', 'Trainer')}</th><th>${t('hub.ch.result', 'Result')}</th><th class="num">${t('hub.run.deaths', 'Deaths')}</th></tr></thead>
        <tbody>${rows.map((r) => html`<tr key=${`${r.rank}-${r.name}`} class=${r.user && c.mine && r.user.id === c.mine.user_id ? 'me' : ''}><td class="rank">${r.rank}</td>
          <td><span class="who"><${HubAvatar} user=${r.user} size=${26} seed=${r.name} />${r.user ? nameOf(r.user) : r.name}${r.source === 'discord' && html`<span class="hb-discord" title=${t('hub.viaDiscord', 'via Discord')}><${HubIcon} name="discord" size=${11} /></span>`}</span></td>
          <td>${resultText(r)}</td><td class="num">${r.deaths}</td></tr>`)}
          ${c.mine && !rows.some((r) => r.user?.id && r.user.id === c.mine.user_id) && html`<tr class="me"><td class="rank">–</td><td><span class="who">${t('hub.ch.you', 'You')}</span></td><td>${resultText(c.mine)}</td><td class="num">${c.mine.deaths}</td></tr>`}</tbody></table></div>`
        : html`<p class="small muted">${who === 'friends' ? t('hub.ch.noFriends', 'None of your friends is in yet.') : t('hub.ch.noResults', 'No results yet – be the first.')}</p>`}
      <p class="small muted">${t('hub.ch.ranked', 'Ranked by result, then deaths. Results come straight from the run – the same board as on the souldew Discord.')}</p></section>
  </div>`;
}

export function HofTab({ params = {}, go }) {
  const sub = ['hof', 'graves', 'challenge'].includes(params.sub) ? params.sub : 'hof';
  return html`<div class="stack-l">
    <div class="seg hb-subtabs" role="tablist" aria-label=${t('hub.tab.hof', 'Hall of Fame')}>${SUBS().map(([id, label]) => html`<button type="button" role="tab" aria-selected=${sub === id} class=${sub === id ? 'on' : ''} onClick=${() => go('hof', { sub: id })}>${label}</button>`)}</div>
    ${sub === 'graves' ? html`<${Graveyard} />` : sub === 'challenge' ? html`<${ChallengePage} />` : html`<${HallOfFame} />`}
  </div>`;
}
