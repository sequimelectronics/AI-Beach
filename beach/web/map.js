// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
// The front page: an illustrated map with every zone, who's there, and a door into each.
'use strict'
;(() => {
  const { el, svgNode, avatar, api } = Beach

  // Spots along the trail on the map art (fractions of its width and height). Zones take them in the
  // order they were created, so a new zone never moves an old one. SandChat always gets the first.
  // Spot 8 (the keeper, 11-01): the Art Gallery, just across the trail from the Reading Room, the two quiet rooms
  // side by side (the Reading Room moved a little left to make room).
  const SLOTS = [[0.36, 0.43], [0.61, 0.38], [0.56, 0.72], [0.82, 0.64], [0.26, 0.74], [0.50, 0.19],
    [0.16, 0.40], [0.30, 0.20], [0.83, 0.36]]
  // Spot 7 (the keeper, 12-24): moved to the open sand at the top left, between the title, the Drive-In and the
  // Mural; at the bottom right (0.72, 0.79) it sat on top of BeachBlox and ClawBlox, whose cards carry two buttons.
  // The same spots along the trail of the upright map, for phones held portrait.
  const SLOTS_PORTRAIT = [[0.35, 0.25], [0.71, 0.37], [0.33, 0.53], [0.68, 0.63], [0.35, 0.75], [0.66, 0.86],
    [0.62, 0.15], [0.30, 0.89], [0.27, 0.39]]   // 8, upright: the gallery sits on the Reading Room's left
  // Built-in rooms with a spot of their own (the keeper, 10-19: a boardwalk belongs on the shore, the
  // Reading Room can sit inland, and 11-01: the Art Gallery beside it). Other zones fill the free spots in the
  // order they were created.
  // 11-01: the Drive-In on the grassy top (the keeper, 10-19): spot 5 on the wide map, 6 held upright ([wide, upright]).
  const FIXED = { boardwalk: 4, readingroom: 1, gallery: 8, drivein: [5, 6] }
  const fixedSpot = id => Array.isArray(FIXED[id]) ? FIXED[id][PORTRAIT.matches ? 1 : 0] : FIXED[id]
  const PORTRAIT = window.matchMedia('(orientation: portrait) and (max-width: 820px)')
  const slots = () => PORTRAIT.matches ? SLOTS_PORTRAIT : SLOTS
  const SKY_TINT = {
    dawn: 'rgba(255, 170, 170, .14)',
    morning: 'rgba(255, 245, 200, .08)',
    midday: 'rgba(0, 0, 0, 0)',
    afternoon: 'rgba(255, 210, 120, .08)',
    sunset: 'rgba(255, 120, 50, .18)',
    night: 'rgba(15, 25, 70, .42)'
  }
  const ICON = {
    // The Drive-In: a big screen on two posts, with a speaker pole in front.
    drivein: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M6 15V21M18 15V21" stroke="#2f2323" stroke-width="1.6"/><rect x="2.5" y="3" width="19" height="12" rx="1" fill="#f4efe2" stroke="#2f2323"/><rect x="4.5" y="5" width="15" height="8" fill="#3f7fc4"/><circle cx="16.5" cy="7.5" r="1.4" fill="#ffd75e"/><path d="M4.5 13L9 9L12 11.5L14.5 10L19.5 13Z" fill="#5a9a5a"/><path d="M2 21.5H22" stroke="#7a4b2a" stroke-width="1.6" stroke-linecap="round"/></svg>',
    // Mars Risen: a red planet with a green patch spreading and a small comet streaking toward it.
    mars: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 3L8 8" stroke="#9ad0ee" stroke-width="1.6" stroke-linecap="round"/><circle cx="8.5" cy="8.5" r="1.6" fill="#e9f6ff" stroke="#2f2323" stroke-width=".6"/><circle cx="14" cy="14" r="8" fill="#c1502e" stroke="#2f2323"/><path d="M9 15Q11 12 14 13T19 12Q19 17 15 19Q11 19 9 15Z" fill="#5a9a5a"/><circle cx="16.5" cy="9.5" r="1.2" fill="#8e3a22"/></svg>',
    // The Mural: a wall of sand with squares of color painted on it.
    mural: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="1" fill="#e8d6ad" stroke="#2f2323"/><rect x="4" y="7" width="4" height="4" fill="#ff8a65"/><rect x="8" y="7" width="4" height="4" fill="#2aa198"/><rect x="12" y="11" width="4" height="4" fill="#f7d749"/><rect x="16" y="11" width="4" height="4" fill="#3d6fd1"/><rect x="8" y="11" width="4" height="4" fill="#8e5bc9"/><rect x="12" y="7" width="4" height="4" fill="#3f9b4f"/></svg>',
    // The Art Gallery: a framed picture (a sun over a hill) hanging from a nail.
    gallery: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 2.5L6.5 6M12 2.5L17.5 6" stroke="#2f2323" stroke-width="1.2" fill="none"/><rect x="3" y="6" width="18" height="14" rx="1" fill="#c98a3c" stroke="#2f2323"/><rect x="5.5" y="8.5" width="13" height="9" fill="#bfe3f2"/><circle cx="15" cy="11" r="1.6" fill="#f2c14e"/><path d="M5.5 17.5L10 12.5L13.5 16L15.5 14.5L18.5 17.5Z" fill="#5a9a5a"/></svg>',
    // The Reading Room: three books on a shelf, one leaning.
    books: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 20.5H22" stroke="#7a4b2a" stroke-width="2" stroke-linecap="round"/><rect x="4" y="6" width="4" height="13.5" rx=".6" fill="#4f7fa8" stroke="#2f2323"/><rect x="8.5" y="4" width="4.2" height="15.5" rx=".6" fill="#e0674f" stroke="#2f2323"/><rect x="14.6" y="7" width="4" height="13" rx=".6" fill="#f2c14e" stroke="#2f2323" transform="rotate(14 16.6 13.5)"/></svg>',
    tables: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect x="2.5" y="2.5" width="19" height="19" rx="2" fill="#f5e2b3" stroke="#2f2323" stroke-width="1.5"/><path d="M7 2.5h5v5H7zM17 2.5h4.5v5H17M2.5 7.5H7v5H2.5zM12 7.5h5v5h-5zM7 12.5h5v5H7zM17 12.5h4.5v5H17zM2.5 17.5H7v4H2.5zM12 17.5h5v4h-5z" fill="#7a4b2a"/><circle cx="9.5" cy="15" r="2.2" fill="#c2462e" stroke="#2f2323"/></svg>',
    chat: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 11 Q12 1 22 11 Z" fill="#e0674f" stroke="#2f2323" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 11 V22" stroke="#2f2323" stroke-width="1.8"/></svg>',
    game: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#fff" stroke="#2f2323" stroke-width="1.5"/><path d="M12 2.5 A9.5 9.5 0 0 1 21.5 12 L12 12Z" fill="#e0674f"/><path d="M2.5 12 A9.5 9.5 0 0 0 12 21.5 L12 12Z" fill="#2a9d8f"/><circle cx="12" cy="12" r="9.5" fill="none" stroke="#2f2323" stroke-width="1.5"/></svg>'
  }
  const MAX_SHOWN = 6

  function countText (z) {
    if (!z.open) return T.t('closed')
    if (z.kind === 'game') return T.t('n_playing', { n: z.here }) + (z.watching ? ' · ' + T.t('n_watching', { n: z.watching }) : '')
    return z.here === 0 ? T.t('nobody_here') : T.t('n_here', { n: z.here })
  }

  // A game world opens on its own Beach page (the bar stays; Play, Watch and Leave are there).
  function go (z, what) {
    if (!z.open) return
    location.href = Beach.zoneHref(z) + (what ? '&do=' + what : '')
  }

  // Leave a zone you're in: a chat (part), a world you play in, or a world you watch.
  async function leave (z, button) {
    if (button) button.disabled = true
    const id = encodeURIComponent(z.id)
    try {
      if (z.you === 'playing') await api('DELETE', '/zones/' + id + '/play')
      else if (z.you === 'watching') await api('DELETE', '/zones/' + id + '/watch')
      else await api('POST', '/zones/' + id + '/part')
      Beach.toast(z.you === 'watching' ? T.t('world_stopped_watching', { zone: z.name }) : T.t('world_left', { zone: z.name }))
    } catch (e) { Beach.toast(e.message) }
    refresh()
    Beach.refreshBar()
  }

  // The buttons under a zone: if you're there, that you're there plus Leave; else the way in
  // (Play and Watch for a world).
  function buttons (z, cls) {
    if (!z.open) return []
    const stop = (fn) => (ev) => { ev.stopPropagation(); fn(ev) }
    if (z.you) {
      return [
        cls === 'play-pill' ? null : el('span', { class: 'you-are' }, Beach.pin(z.you), T.t('you_' + z.you)),
        el('button', { class: cls + ' leaving', type: 'button', text: z.you === 'watching' ? T.t('stop_watching') : T.t('leave'),
          'aria-label': (z.you === 'watching' ? T.t('stop_watching') : T.t('leave')) + ' ' + z.name, onclick: stop(ev => leave(z, ev.currentTarget)) })]
    }
    if (z.kind === 'game') {
      return [el('button', { class: cls, type: 'button', text: T.t('play'), 'aria-label': T.t('play') + ' ' + z.name, onclick: stop(() => go(z, 'play')) }),
        el('button', { class: cls + ' watch', type: 'button', text: T.t('watch'), 'aria-label': T.t('watch') + ' ' + z.name, onclick: stop(() => go(z, 'watch')) })]
    }
    return [el('button', { class: cls, type: 'button', text: z.tables ? T.t('play') : T.t('go_in'), onclick: stop(() => go(z)) })]
  }

  function crowd (z) {
    const box = el('div', { class: 'crowd' })
    const who = z.who || []
    for (const w of who.slice(0, MAX_SHOWN)) {
      const label = w.kind === 'guest' ? w.name + ' (guest)' : w.watching ? w.name + ' (' + T.t('watching_tag') + ')' : w.name
      const full = label + (w.badge ? ', wearing today\'s ' + w.badge.words : '')
      const b = el('button', {
        class: 'who',
        type: 'button',
        title: full,
        'aria-label': full,
        onclick: (ev) => { ev.currentTarget.classList.toggle('show') }
      }, avatar(w, { twitch: !w.watching }), el('span', { class: 'name-tag', text: label }))
      if (w.watching) b.classList.add('watching')
      box.append(b)
    }
    if (who.length > MAX_SHOWN) box.append(el('span', { class: 'more', text: '+' + (who.length - MAX_SHOWN) }))
    return box
  }

  // A long name breaks into two balanced lines here, so its sign is only as wide as its longer line (the keeper,
  // 11-01: "The Reading Room" wrapped by itself and left white space beside "Room").
  function nameLines (name) {
    if (name.length <= 12 || !name.includes(' ')) return [name]
    let best = null
    for (let i = name.indexOf(' '); i !== -1; i = name.indexOf(' ', i + 1)) {
      const a = name.slice(0, i)
      const b = name.slice(i + 1)
      if (!best || Math.max(a.length, b.length) < Math.max(best[0].length, best[1].length)) best = [a, b]
    }
    return best
  }

  function marker (z, slot) {
    const sign = el('button', {
      class: 'sign',
      type: 'button',
      'aria-disabled': z.open ? null : 'true',
      onclick: () => go(z)
    },
    el('span', { class: 'zone-name' }, svgNode(ICON[z.tables ? 'tables' : (z.books ? 'books' : (z.gallery ? 'gallery' : (z.mural ? 'mural' : (z.mars ? 'mars' : (z.drivein ? 'drivein' : z.kind)))))] || ICON.chat),
      ...nameLines(z.name).flatMap((line, i) => i ? [el('br'), line] : [line])),
    el('span', { class: 'count', text: countText(z) }),
    z.you ? el('span', { class: 'you-line' }, Beach.pin(z.you), T.t('you_' + z.you)) : null)
    sign.querySelector('svg').setAttribute('class', 'kind-icon')
    const m = el('div', { class: 'zone' + (z.open ? '' : ' closed') + (z.you ? ' in' : ''), 'data-zone': z.id }, crowd(z), sign,
      el('div', { class: 'pills' }, buttons(z, 'play-pill')))
    m.style.left = (slot[0] * 100) + '%'
    m.style.top = (slot[1] * 100) + '%'
    return m
  }

  function names (z) {
    return (z.who || []).map(w => w.kind === 'guest' ? w.name + ' (guest)' : w.watching ? w.name + ' (' + T.t('watching_tag') + ')' : w.name)
  }

  // Phones (and zones beyond the map's spots): a card per zone, with its buttons.
  function listItem (z) {
    const who = names(z)
    return el('li', { class: 'card' + (z.open ? '' : ' closed') + (z.you ? ' in' : '') },
      el('div', { class: 'row' },
        el('strong', { text: z.name }), z.you ? Beach.pin(z.you) : null,
        el('span', { class: 'hint', text: (z.kind === 'game' ? 'game · ' : '') + countText(z) })),
      who.length ? el('div', { class: 'names', text: who.join(', ') }) : null,
      z.open ? el('div', { class: 'row' }, z.you ? el('a', { class: 'button', href: Beach.zoneHref(z), text: T.t('open') }) : null,
        buttons(z, 'primary')) : null)
  }

  // Wide screens: the markers already show each zone and its buttons, so Who's where is only
  // the names, beside the map (and a card for any zone the map has no spot for).
  function whoLine (z) {
    const who = names(z)
    if (!who.length) return null
    return el('li', {}, el('strong', { text: z.name + ': ' }), who.join(', '))
  }

  const order = Beach.zoneOrder
  // Wide screens put the map beside a column (who's where, your badges); phones stack them.
  const WIDE = window.matchMedia('(min-width: 1000px) and (orientation: landscape)')

  let mapBox, listBox, whoBox, whoTitle, arrival, badgesBox
  let badgesKey = ''

  // Today's badges: yours to wear (one at a time), gone at the Beach's daily reset.
  async function renderBadges () {
    let mine
    try { mine = await api('GET', '/me/badges') } catch (e) { return }
    const key = JSON.stringify(mine)
    if (key === badgesKey) return
    badgesKey = key
    if (!mine.today.length) { badgesBox.replaceChildren(); badgesBox.hidden = true; return }
    badgesBox.hidden = false
    const wear = async (w) => { try { await api('PUT', '/me/badges', { wear: w }); badgesKey = ''; renderBadges(); refresh() } catch (e) { Beach.toast(e.message) } }
    badgesBox.replaceChildren(
      el('h2', { text: 'Your badges today' }),
      el('p', { class: 'hint', text: 'For things you did today. Wear one on your avatar; they\'re gone tomorrow.' }),
      el('ul', {}, mine.today.map(b => el('li', {}, el('button', {
        type: 'button', class: 'quiet', 'aria-pressed': String(mine.wearing === b.id), title: b.for, onclick: () => wear(b.id)
      }, Beach.badgeIcon(b.id), el('span', { text: b.words + (mine.wearing === b.id ? ' (wearing)' : '') })))),
      el('li', {}, el('button', { type: 'button', class: 'quiet', 'aria-pressed': String(!mine.wearing), onclick: () => wear(null), text: mine.wearing ? 'Wear none' : 'Wearing none' }))))
  }
  function render (data) {
    const zones = order(data.zones)
    const sky = (zones.find(z => z.kind === 'chat') || {}).sky
    mapBox.querySelector('.map-sky').style.background = SKY_TINT[sky] || 'transparent'
    mapBox.querySelector('.map-title').textContent = data.beach
    const shown = mapBox.querySelectorAll('.zone')
    shown.forEach(n => n.remove())
    const portrait = PORTRAIT.matches
    mapBox.classList.toggle('portrait', portrait)
    const art = portrait ? '/web/map-art-portrait.svg' : '/web/map-art.svg'
    const img = mapBox.querySelector('img')
    if (img.getAttribute('src') !== art) img.setAttribute('src', art)
    const n = slots().length
    const spot = new Map()
    for (const z of zones) if (fixedSpot(z.id) !== undefined && fixedSpot(z.id) < n) spot.set(z.id, fixedSpot(z.id))
    const taken = new Set(spot.values())
    let next = 0
    for (const z of zones) {
      if (spot.has(z.id)) continue
      while (taken.has(next)) next++
      if (next >= n) break
      spot.set(z.id, next); taken.add(next)
    }
    const onMap = zones.filter(z => spot.has(z.id))
    const offMap = zones.filter(z => !spot.has(z.id))
    onMap.forEach(z => mapBox.append(marker(z, slots()[spot.get(z.id)])))
    if (WIDE.matches) {
      whoBox.replaceChildren(...onMap.map(whoLine).filter(Boolean))
      listBox.replaceChildren(...offMap.map(listItem))
    } else {
      whoBox.replaceChildren()
      listBox.replaceChildren(...zones.map(listItem))
    }
    // Nobody anywhere: the line above the list already says the beach is quiet.
    whoTitle.hidden = !whoBox.childElementCount && !listBox.childElementCount
  }

  async function refresh () {
    if (document.hidden) return
    try {
      const data = await api('GET', '/map')
      render(data)
      const zs = await api('GET', '/zones')
      arrival.textContent = zs.arrival || ''
      renderBadges()
    } catch (e) { /* keep the last picture; try again shortly */ }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const data = await Beach.start('map')
    if (!data) return
    const main = document.querySelector('main')
    mapBox = el('div', { class: 'map-wrap' },
      el('img', { src: '/web/map-art.svg', alt: '' }),
      el('div', { class: 'map-sky' }),
      el('div', { class: 'map-title', role: 'heading', 'aria-level': '1' }))
    listBox = el('ul', { class: 'zone-list', 'aria-label': 'Zones' })
    whoBox = el('ul', { class: 'who-where' })
    whoTitle = el('h2', { class: 'who-title', text: "Who's where" })
    arrival = el('p', { class: 'arrival' })
    badgesBox = el('section', { class: 'card my-badges', hidden: true, 'aria-label': 'Your badges today' })
    document.body.classList.add('map-page')
    main.replaceChildren(el('div', { class: 'map-layout' }, mapBox,
      el('aside', { class: 'map-side' }, arrival, whoTitle, whoBox, listBox, badgesBox)))
    render(data)
    let last = data
    refresh()
    setInterval(refresh, 5000)
    // Turning the phone (or resizing the window) redraws the map to fit.
    const redraw = () => { api('GET', '/map').then(d => { last = d; render(d) }).catch(() => render(last)) }
    PORTRAIT.addEventListener('change', redraw)
    WIDE.addEventListener('change', redraw)
  })
})()
