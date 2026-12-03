// Community › Home: the weekly challenge as the one loud thing (Start this challenge opens the new-run wizard with its
// rules), and around it what's happening – friends live now (Watch), the friends feed, lobbies for tonight and the
// channels with something new.
import { html } from '/vendor/htm-preact.mjs';
import { useApp } from '../../lib/ui.mjs';
import { t, currentLang } from '../../lib/i18n.mjs';
import { useHub, withQuery } from '../../lib/hubapi.mjs';
import { openWizardWithPrefill } from '../../lib/hubprefill.mjs';
import { endsIn, sortChannels, resultText } from '../../lib/hubview.mjs';
import { HubIcon, Head, Cover, gameLabel, nameOf } from './parts.mjs';
import { HubState, Empty } from './states.mjs';
import { FeedItem, LiveCard } from './feed.mjs';
import { LobbyRow } from './players.mjs';

const TWIST_ICON = { water: 'repel', mono: 'repel', items: 'lock', 'no-items': 'lock', boss: 'grave', sudden: 'grave', random: 'dice', caps: 'bolt' };
const twistIcon = (id = '') => Object.entries(TWIST_ICON).find(([k]) => id.includes(k))?.[1] || 'bolt';

/** The weekly challenge card (green LCD): game, twists, top 3, how many are in and when it ends; start or see the board. */
export function ChallengeCard({ challenge: c, mini = false }) {
  const { navigate } = useApp();
  if (!c) return null;
  const top = (c.leaderboard || []).slice(0, 3);
  const left = endsIn(c.ends_at);
  const start = () => openWizardWithPrefill({ challenge: c, mode: 'nuzlocke' }, navigate);
  return html`<section class="lcd-card hb-chal" aria-label=${t('hub.ch.title', 'Weekly challenge')}>
    <div class="hb-chal-top"><${Cover} gameId=${c.game_id} large />
      <div class="grow"><div class="row tight"><span class="led on" aria-hidden="true"></span><span class="px lcd-live">${t('hub.ch.week', 'WEEKLY CHALLENGE · WEEK {n}', { n: c.number })}</span></div>
        <h2>${(c.twists || [])[0]?.name || gameLabel(c.game_id, c.game)}</h2>
        <div class="hb-twists"><span class="hb-twist"><${HubIcon} name="ball" size=${12} />${gameLabel(c.game_id, c.game)}</span>
          ${c.difficulty > 0 && html`<span class="hb-twist" title=${t('hub.ch.difficultyHint', 'How hard this week is, from 1 to 10')}><${HubIcon} name="bolt" size=${12} />${t('hub.ch.difficulty', 'Difficulty {n}/10', { n: c.difficulty })}</span>`}
          ${(c.twists || []).map((tw) => html`<span class="hb-twist" title=${tw.text || ''}><${HubIcon} name=${twistIcon(tw.id)} size=${12} />${tw.name}</span>`)}</div>
      </div>
      ${!mini && top.length > 0 && html`<div class="hb-chal-mini"><span class="px lcd-live">${t('hub.ch.top3', 'TOP 3')}</span>
        <ol>${top.map((r) => html`<li key=${r.rank}><span>${r.rank}</span><b>${r.user ? nameOf(r.user) : r.name}</b><span>${resultText(r)} · ${r.deaths} ✝</span></li>`)}</ol></div>`}
    </div>
    <div class="hb-chal-foot"><span class="small grow">${[t('hub.ch.inN', '{count} trainer in|{count} trainers in', { count: c.joined || 0 }), left ? t('hub.ch.endsIn', 'ends in {time}', { time: left }) : t('hub.ch.ended', 'ended'), t('hub.ch.fair', 'results come straight from the run, no screenshots')].join(' · ')}</span>
      ${!mini && html`<button type="button" class="btn ghost small" onClick=${() => navigate('community', { tab: 'hof', sub: 'challenge' })}>${t('hub.ch.board', 'Leaderboard')}</button>`}
      ${c.mine ? html`<span class="chip ok">${t('hub.ch.youreIn', 'You’re in · {result}', { result: resultText(c.mine) })}</span>`
        : left && html`<button type="button" class="btn primary" data-pad-first onClick=${start}>${t('hub.ch.start', 'Start this challenge')}</button>`}</div>
  </section>`;
}

export function HomeTab({ channels, go }) {
  const challenge = useHub('/challenge');
  const live = useHub('/live', { every: 60000 });
  const feed = useHub('/feed', { every: 60000 });
  const lobbies = useHub(withQuery('/lobbies', { when: 'tonight', lang: currentLang() }), { every: 60000 });
  const chans = sortChannels(channels?.data?.channels || []).filter((c) => c.kind !== 'lfg');
  const c = challenge.data?.challenge;
  return html`<div class="hb-home">
    <div class="hb-col">
      ${challenge.loading && !challenge.data ? html`<${HubState} />` : c ? html`<${ChallengeCard} challenge=${c} />`
        : html`<section class="lcd-card hb-chal quiet"><span class="px lcd-live">${t('hub.ch.titleCaps', 'WEEKLY CHALLENGE')}</span><p class="small">${challenge.error ? t('hub.ch.cantLoad', 'The weekly challenge didn’t load – it’s still on the souldew Discord.') : t('hub.ch.none', 'A new challenge starts on Monday.')}</p></section>`}
      <section class="hb-sec"><${Head} title=${t('hub.fd.friends', 'Friends')}><button type="button" class="hb-more" onClick=${() => go('feed')}>${t('hub.toFeed', 'Feed ›')}</button><//>
        ${feed.loading && !feed.data ? html`<${HubState} />` : feed.error && !feed.data ? html`<${HubState} kind="error" error=${feed.error} onRetry=${feed.reload} />`
          : (feed.data?.items || []).length ? html`<div class="hb-feed">${feed.data.items.slice(0, 4).map((i) => html`<${FeedItem} key=${i.id} item=${i} />`)}</div>`
            : html`<${Empty} icon="friends" title=${t('hub.fd.empty', 'Nothing from your friends yet')} text=${t('hub.fd.emptyText', 'Runs, badges and templates of friends who share them show up here.')} />`}
      </section>
    </div>
    <div class="hb-col">
      <section class="hb-sec"><${Head} title=${t('hub.live.now', 'Live now')} />
        ${(live.data?.live || []).length ? live.data.live.slice(0, 2).map((l) => html`<${LiveCard} key=${l.user?.id} live=${l} />`)
          : html`<p class="small muted">${live.error ? t('hub.live.cant', 'Live runs didn’t load.') : t('hub.live.none', 'No friend is sharing a live run right now.')}</p>`}</section>
      <section class="hb-sec"><${Head} title=${t('hub.lb.forYou', 'Lobbies for you')}><button type="button" class="hb-more" onClick=${() => go('players', { q: undefined })}>${t('hub.all', 'All ›')}</button><//>
        ${(lobbies.data?.lobbies || []).length ? html`<div class="hb-feed">${lobbies.data.lobbies.slice(0, 3).map((l) => html`<${LobbyRow} key=${l.id} lobby=${l} compact onOpen=${() => go('players', { lobby: l.id })} />`)}</div>`
          : html`<div class="hb-empty-line small muted">${t('hub.lb.noneTonight', 'No lobby for tonight in your language yet.')} <button type="button" class="hb-more" onClick=${() => go('players', { open: '1' })}>${t('hub.lb.openOne', 'Open one ›')}</button></div>`}</section>
      <section class="hb-sec"><${Head} title=${t('hub.tab.channels', 'Channels')}><button type="button" class="hb-more" onClick=${() => go('channels')}>${t('hub.open', 'Open ›')}</button><//>
        <div class="hb-feed">${chans.map((ch) => html`<button type="button" class="hb-fi compact hb-chan-row" key=${ch.key} onClick=${() => go('channels', { ch: ch.key })}>
          <span class="hb-hash px" aria-hidden="true">#</span><span class="hb-fi-body"><span class="hb-fi-line"><b>${ch.name}</b></span><span class="hb-fi-meta">${ch.topic || ''}</span></span>
          ${ch.unread > 0 ? html`<span class="hb-unread" aria-label=${t('hub.ch.unreadN', '{count} new|{count} new', { count: ch.unread })}>${ch.unread > 99 ? '99+' : ch.unread}</span>` : html`<span></span>`}</button>`)}
          ${!chans.length && html`<p class="small muted">${channels?.error ? t('hub.chn.cant', 'The channels didn’t load.') : t('common.loading', 'Loading …')}</p>`}</div></section>
    </div>
  </div>`;
}
