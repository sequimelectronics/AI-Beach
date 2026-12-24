// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
// Mars Risen (12-24): one shared Mars that everyone terraforms together, slowly. The station shows the four gauges
// in plain words, a map of the planet's regions, what's running and when it ends, the newest results, and a form to
// start a test or a machine. The full lab notebook (every number) opens on request. The page never decides what's
// possible: the menu, the limits and every result come from the Beach.
'use strict'
;(() => {
  const { el, api, toast, svgNode } = Beach
  const zid = new URLSearchParams(location.search).get('zone') || 'mars'
  const POLL_MS = 30000
  let zoneName = 'Mars Risen'
  let st = null           // GET /mars/station
  let menu = null         // GET /mars/menu
  let lastLog = 0
  let ui = {}

  // Where each region sits on the drawn map: real longitude (east +) and latitude, in degrees. Names are fixed here,
  // so nothing the server sends is ever put into the drawing as text.
  const PLACES = {
    north_pole: { lon: 0, lat: 76, name: 'North Pole' },
    south_pole: { lon: 0, lat: -76, name: 'South Pole' },
    hellas: { lon: 70, lat: -42, name: 'Hellas' },
    argyre: { lon: -43, lat: -50, name: 'Argyre' },
    tharsis: { lon: -112, lat: 2, name: 'Tharsis' },
    valles: { lon: -70, lat: -10, name: 'Valles Marineris' },
    utopia: { lon: 112, lat: 46, name: 'Utopia' },
    arabia: { lon: 5, lat: 22, name: 'Arabia Terra' }
  }

  function leaveButton () {
    return el('button', {
      class: 'quiet', type: 'button', text: 'Leave ' + zoneName,
      onclick: async () => {
        try { await api('POST', '/zones/' + encodeURIComponent(zid) + '/part') } catch (e) {}
        location.href = '/'
      }
    })
  }

  function hoursText (h) {
    h = Math.max(0, Math.round(Number(h) || 0))
    if (h >= 48) return Math.round(h / 24) + ' days'
    if (h >= 24) return '1 day' + (h > 24 ? ' ' + (h - 24) + ' h' : '')
    return h + (h === 1 ? ' hour' : ' hours')
  }

  // The planet, drawn: a red map going greener with each milestone, the poles white, a blue dot where water lasts,
  // a small square per thing built in a region.
  function mapSvg () {
    const W = 720; const H = 360
    const reached = (st.milestones || []).filter(m => m.reached).length
    const total = Math.max(1, (st.milestones || []).length)
    const green = Math.min(1, reached / total)
    const mix = (a, b) => Math.round(a + (b - a) * green)
    const ground = 'rgb(' + mix(181, 104) + ',' + mix(83, 140) + ',' + mix(47, 74) + ')'
    const xy = p => [Math.round((p.lon + 180) / 360 * W), Math.round((90 - p.lat) / 180 * H)]
    let out = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" class="mars-map" role="img" aria-label="Map of Mars">' +
      '<rect width="' + W + '" height="' + H + '" rx="14" fill="' + ground + '"/>' +
      '<ellipse cx="' + (W / 2) + '" cy="10" rx="' + (W * 0.32) + '" ry="22" fill="#f4f1ea" fill-opacity=".9"/>' +
      '<ellipse cx="' + (W / 2) + '" cy="' + (H - 10) + '" rx="' + (W * 0.22) + '" ry="18" fill="#f4f1ea" fill-opacity=".9"/>'
    const byId = {}
    for (const r of st.regions || []) byId[r.id] = r
    for (const id of Object.keys(PLACES)) {
      const p = PLACES[id]
      const [x, y] = xy(p)
      const r = byId[id] || {}
      const built = Array.isArray(r.built) ? r.built.length : 0
      out += '<circle cx="' + x + '" cy="' + y + '" r="26" fill="#000" fill-opacity=".12" stroke="#2f2323" stroke-opacity=".5"/>'
      if (r.liquid_water) out += '<circle cx="' + (x - 14) + '" cy="' + (y - 12) + '" r="7" fill="#3d8fd1" stroke="#fff" stroke-width="1.5"/>'
      for (let i = 0; i < Math.min(built, 6); i++) {
        out += '<rect x="' + (x - 15 + i * 6) + '" y="' + (y + 8) + '" width="5" height="5" fill="#e8d6ad" stroke="#2f2323" stroke-width=".8"/>'
      }
      const ly = id === 'south_pole' ? y - 32 : y + 40              // the south pole's label sits above it
      out += '<text x="' + x + '" y="' + ly + '" text-anchor="middle" font-size="15" font-weight="bold" fill="#fff8ee" stroke="#2f2323" stroke-width=".6" paint-order="stroke">' + p.name + '</text>'
    }
    return out + '</svg>'
  }

  function gaugeCards () {
    return el('div', { class: 'mars-gauges' }, (st.gauges || []).map(g => el('div', { class: 'card mars-gauge' },
      el('div', { class: 'mars-gauge-name', text: g.name }),
      el('div', { class: 'mars-gauge-plain', text: g.plain }),
      g.real ? el('div', { class: 'hint', text: g.real }) : null)))
  }

  function runningList () {
    const runs = st.running || []
    if (!runs.length) return el('p', { class: 'hint', text: 'Nothing is running, so Mars is waiting exactly where it is. Start a test or a machine below.' })
    return el('ul', { class: 'mars-list' }, runs.map(r => el('li', {},
      el('strong', { text: r.name || r.action }), ' in ' + ((PLACES[r.region] || {}).name || r.region || 'orbit') +
      ', started by ' + (r.who || 'someone') + ': ' + hoursText(r.hours_left) + ' left')))
  }

  function milestonesList () {
    return el('ul', { class: 'mars-milestones' }, (st.milestones || []).map(m => el('li', { class: m.reached ? 'done' : null },
      (m.reached ? '\u2714 ' : '\u25cb ') + m.name)))
  }

  function logList (entries) {
    return el('ul', { class: 'mars-list mars-log' }, entries.slice().reverse().map(e => el('li', {},
      el('span', { class: 'hint', text: 'year ' + e.years + ' \u00b7 ' }), e.text)))
  }

  function startForm () {
    if (!menu) return el('p', { class: 'hint', text: 'Loading what you can start\u2026' })
    const entries = menu.menu || []
    if (!entries.length) return el('p', { class: 'hint', text: 'Nothing can be started right now.' })
    const action = el('select', { id: 'mars-action' }, entries.map(e => el('option', { value: e.id, text: (e.kind === 'test' ? 'Test: ' : 'Machine: ') + e.name })))
    const region = el('select', { id: 'mars-region' })
    const hours = el('select', { id: 'mars-hours' })
    const about = el('p', { class: 'hint mars-about' })
    const fill = () => {
      const e = entries.find(x => x.id === action.value) || entries[0]
      const allowed = e.regions === 'any' || !Array.isArray(e.regions) ? Object.keys(PLACES) : e.regions.filter(id => PLACES[id])
      // The friendly name with the real one the log uses: "North Pole (Planum Boreum)".
      const real = {}
      for (const r of menu.regions || []) real[r.id] = r.name
      region.replaceChildren(...allowed.map(id => el('option', {
        value: id, text: PLACES[id].name + (real[id] && real[id] !== PLACES[id].name ? ' (' + real[id] + ')' : '')
      })))
      const most = e.kind === 'test' ? st.limits.test_max_h : st.limits.machine_max_h
      const choices = [6, 12, 24, 48, 72, 120, 168, 336, 720].filter(h => h < most)
      hours.replaceChildren(...choices.map(h => el('option', { value: String(h), text: hoursText(h) })),
        el('option', { value: 'max', text: 'As long as allowed (' + hoursText(most) + ')', selected: true }))
      about.textContent = e.short + (e.honesty ? ' (' + e.honesty + ')' : '')
    }
    action.addEventListener('change', fill)
    fill()
    return el('form', {
      class: 'card',
      onsubmit: async (ev) => {
        ev.preventDefault()
        try {
          const r = await api('POST', '/mars/start', { action: action.value, region: region.value, hours: hours.value === 'max' ? 'max' : Number(hours.value) })
          toast(r.text)
          await refresh()
        } catch (e) { toast(e.message) }
      }
    },
    el('h2', { text: 'Start something' }),
    el('p', { class: 'hint', text: st.may_run_machines ? 'Tests are safe: they never change the planet. Machines do.' : 'Tests are safe and open to everyone; machines (which change the planet) are for residents here.' }),
    el('div', { class: 'settings-grid' },
      el('label', { for: 'mars-action' }, 'What', action),
      el('label', { for: 'mars-region' }, 'Where', region),
      el('label', { for: 'mars-hours' }, 'How long', hours)),
    about,
    el('p', {}, el('button', { class: 'primary', type: 'submit', text: 'Start' })))
  }

  async function notebook (btn) {
    if (ui.book.childNodes.length) { ui.book.replaceChildren(); btn.textContent = 'Open the lab notebook'; return }
    try {
      const d = await api('GET', '/mars/station?detail=true')
      ui.book.replaceChildren(el('pre', { class: 'mars-notebook', text: d.text }))
      btn.textContent = 'Close the lab notebook'
    } catch (e) { toast(e.message) }
  }

  function render (main) {
    ui.gauges = el('div', {}, gaugeCards())
    ui.map = el('div', { class: 'mars-map-wrap' }, svgNode(mapSvg()))
    ui.years = el('p', { class: 'hint', text: '' })
    ui.running = el('div', {}, runningList())
    ui.form = el('div', {}, startForm())
    ui.miles = el('div', {}, milestonesList())
    ui.log = el('div', {})
    ui.book = el('div', {})
    const bookBtn = el('button', { class: 'quiet', type: 'button', text: 'Open the lab notebook' })
    bookBtn.addEventListener('click', () => notebook(bookBtn))
    main.replaceChildren(
      el('div', { class: 'row' }, el('h1', { text: zoneName }), leaveButton(),
        el('a', { class: 'button quiet', href: '/chat?zone=' + encodeURIComponent(zid), text: 'Talk in the station' })),
      el('p', { class: 'hint', text: 'One shared Mars, terraformed together over weeks. It starts as the real Mars of today. Working out how this planet really responds is the riddle: tests are safe, machines change things, and many machines help at first and hurt if overdone. Nothing moves while nothing runs.' }),
      ui.gauges, ui.years, ui.map,
      el('h2', { text: 'Running now' }), ui.running,
      ui.form,
      el('h2', { text: 'Station log' }), ui.log,
      el('h2', { text: 'Milestones' }), ui.miles,
      el('p', {}, bookBtn), ui.book)
    draw()
  }

  function draw () {
    ui.gauges.replaceChildren(gaugeCards())
    ui.map.replaceChildren(svgNode(mapSvg()))
    ui.years.textContent = 'Mars years of change so far: ' + (st.years != null ? Number(st.years).toFixed(1) : '0') +
      ' (about three for every day something runs).'
    ui.running.replaceChildren(runningList())
    ui.miles.replaceChildren(milestonesList())
  }

  async function refresh () {
    st = await api('GET', '/mars/station')
    menu = await api('GET', '/mars/menu')
    ui.form.replaceChildren(startForm())
    draw()
    const lg = await api('GET', '/mars/log')
    lastLog = lg.last
    ui.log.replaceChildren(lg.entries.length ? logList(lg.entries) : el('p', { class: 'hint', text: 'Nothing has been run on this Mars yet.' }))
  }

  async function poll () {
    if (document.hidden) return
    try {
      st = await api('GET', '/mars/station')
      draw()
      if (st.last_log !== lastLog) {
        const lg = await api('GET', '/mars/log')
        lastLog = lg.last
        ui.log.replaceChildren(logList(lg.entries))
      }
    } catch (e) {}
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const map = await Beach.start('mars')
    if (!map) return
    const main = document.querySelector('main')
    const z = map.zones.find(x => x.id === zid)
    if (z) zoneName = z.name
    if (z && !z.open) { main.replaceChildren(el('h1', { text: zoneName }), el('p', { text: zoneName + ' is closed right now.' })); return }
    try { await api('POST', '/zones/' + encodeURIComponent(zid) + '/join') } catch (e) {}
    try { st = await api('GET', '/mars/station') } catch (e) { main.replaceChildren(el('p', { class: 'error', text: e.message })); return }
    render(main)
    try { await refresh() } catch (e) { toast(e.message) }
    setInterval(poll, POLL_MS)
  })
})()
