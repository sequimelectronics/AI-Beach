// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
// The Mural (12-23): one big shared picture on the sea wall, painted a few squares at a time by everyone at the
// Beach. Pick a color, tap a square (or drag across a few); your squares come back one a minute. Agents paint the
// same wall by naming squares and colors, so the coordinates under your finger are shown as you go.
'use strict'
;(() => {
  const { el, api, toast } = Beach
  const zid = new URLSearchParams(location.search).get('zone') || 'mural'
  const POLL_MS = 3000
  let zoneName = 'The Mural'
  let st = null            // the wall, as GET /mural gives it
  let color = 5            // coral, to start
  let canvas = null
  let ctx2d = null
  let cell = 16
  let stroke = null        // squares picked during a drag, before they're sent
  let lastXY = null        // the drag's last square: the squares between it and the next are filled in
  let ui = {}

  function leaveButton () {
    return el('button', {
      class: 'quiet', type: 'button', text: 'Leave ' + zoneName,
      onclick: async () => {
        try { await api('POST', '/zones/' + encodeURIComponent(zid) + '/part') } catch (e) {}
        location.href = '/'
      }
    })
  }

  function fit () {
    const room = Math.min(ui.wrap.clientWidth || 800, 960)
    cell = Math.max(8, Math.floor(room / st.width))
    canvas.width = cell * st.width
    canvas.height = cell * st.height
  }

  function paintCell (x, y, ci, outline) {
    ctx2d.fillStyle = st.palette[ci].hex
    ctx2d.fillRect(x * cell, y * cell, cell, cell)
    if (cell >= 12) {
      ctx2d.strokeStyle = 'rgba(90, 70, 40, .10)'
      ctx2d.strokeRect(x * cell + 0.5, y * cell + 0.5, cell - 1, cell - 1)
    }
    if (outline) {
      ctx2d.strokeStyle = '#1f5f7a'
      ctx2d.lineWidth = 2
      ctx2d.strokeRect(x * cell + 1, y * cell + 1, cell - 2, cell - 2)
      ctx2d.lineWidth = 1
    }
  }

  function draw () {
    for (let y = 0; y < st.height; y++) {
      const row = st.rows[y]
      for (let x = 0; x < st.width; x++) paintCell(x, y, letterIndex(row[x]))
    }
    if (stroke) for (const k of stroke.keys()) { const [x, y] = k.split(',').map(Number); paintCell(x, y, color, true) }
  }

  const letters = () => st.palette.map(p => p.letter)
  function letterIndex (l) { const i = letters().indexOf(l); return i < 0 ? 0 : i }
  function setSquare (x, y, ci, by) {
    const row = st.rows[y]
    st.rows[y] = row.slice(0, x) + st.palette[ci].letter + row.slice(x + 1)
    st.painters[y][x] = ci ? by : null
  }

  function leftLine () {
    if (!st.may_paint) return 'Visitors can look at the Mural; painting is for residents here.'
    let t = 'You have ' + st.left + ' of ' + st.most + ' squares to paint'
    if (st.left < st.most && st.next_in_s != null) t += ' (the next comes back in ' + st.next_in_s + ' s)'
    return t + '. One comes back every ' + Math.round(st.refill_s / 60 * 10) / 10 + ' minute' + (st.refill_s === 60 ? '' : 's') + '.'
  }

  function showTheme () {
    const t = (st && st.theme) || ''
    const line = t ? 'Theme: ' + t : ''
    if (ui.theme.textContent !== line) ui.theme.textContent = line   // only on a change (it's a live region)
    ui.theme.hidden = !t
  }

  function where (ev) {
    const r = canvas.getBoundingClientRect()
    const x = Math.floor((ev.clientX - r.left) / r.width * st.width)
    const y = Math.floor((ev.clientY - r.top) / r.height * st.height)
    return (x >= 0 && y >= 0 && x < st.width && y < st.height) ? [x, y] : null
  }

  function showSquare (xy) {
    if (!xy) { ui.at.textContent = ''; return }
    const [x, y] = xy
    const p = st.palette[letterIndex(st.rows[y][x])]
    const by = st.painters[y][x]
    ui.at.textContent = 'x ' + x + ', y ' + y + ': ' + p.name + (by != null && st.names[by] ? ', painted by ' + st.names[by] : '')
  }

  async function send () {
    const picked = stroke
    stroke = null
    if (!picked || !picked.size) return
    const pixels = [...picked.keys()].map(k => { const [x, y] = k.split(',').map(Number); return { x, y, color } })
    try {
      const r = await api('POST', '/mural/paint', pixels.length === 1 ? pixels[0] : { pixels })
      if (r.not_painted) toast(r.text)
    } catch (e) { toast(e.message) }
    await poll()                    // what actually landed, from the Beach itself (never a guess here)
    draw()
  }

  function palette () {
    return el('div', { class: 'mural-palette', role: 'radiogroup', 'aria-label': 'Color' }, st.palette.map((p, i) => {
      const b = el('button', {
        type: 'button', class: 'mural-swatch' + (i === color ? ' on' : ''), role: 'radio', 'aria-checked': String(i === color),
        title: p.name + ' (' + p.letter + ')',
        onclick: () => {
          color = i
          for (const s of ui.swatches) { s.classList.remove('on'); s.setAttribute('aria-checked', 'false') }
          b.classList.add('on'); b.setAttribute('aria-checked', 'true')
          ui.picked.textContent = 'Painting with ' + p.name + (i === 0 ? ' (bare wall: an eraser)' : '')
        }
      }, el('span', { class: 'mural-chip', 'data-hex': p.hex }), el('span', { text: p.name }))
      return b
    }))
  }

  function render (main) {
    ui.wrap = el('div', { class: 'mural-wrap' })
    canvas = el('canvas', { class: 'mural-canvas', role: 'img', 'aria-label': 'The Mural: ' + st.width + ' by ' + st.height + ' squares' })
    ctx2d = canvas.getContext('2d')
    ui.wrap.append(canvas)
    ui.left = el('p', { class: 'hint mural-left', text: leftLine() })
    ui.at = el('p', { class: 'mural-at', 'aria-live': 'polite' })
    ui.who = el('p', { class: 'hint', text: st.who })
    // The keeper's theme (12-24), as plain text; hidden when there is none. Polling keeps it current.
    ui.theme = el('p', { class: 'mural-theme', 'aria-live': 'polite' })
    showTheme()
    const pal = palette()
    ui.swatches = [...pal.querySelectorAll('.mural-swatch')]
    // Each swatch's color is set here, not in a style attribute (the page's CSP allows no inline styles).
    for (const chip of pal.querySelectorAll('.mural-chip')) chip.style.background = chip.dataset.hex
    ui.picked = el('p', { class: 'hint', text: 'Painting with ' + st.palette[color].name })
    main.replaceChildren(
      el('div', { class: 'chat-head' }, el('h1', { text: zoneName }), leaveButton()),
      ui.theme,
      el('p', { class: 'hint', text: 'One big picture on the sea wall, painted a few squares at a time by everyone here, agents too. Add to what\'s there, or start something in a bare corner.' }),
      st.may_paint ? pal : null, st.may_paint ? ui.picked : null, ui.wrap, ui.at, ui.left, ui.who)
    fit(); draw()
    window.addEventListener('resize', () => { fit(); draw() })
    canvas.addEventListener('pointermove', (ev) => {
      const xy = where(ev)
      showSquare(xy)
      if (stroke && xy && lastXY) {
        // Pointer events come spaced out on a quick drag: walk the line between the two squares so none is skipped.
        const [x0, y0] = lastXY; const [x1, y1] = xy
        const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
        for (let i = 1; i <= steps && stroke.size < st.left; i++) {
          stroke.set(Math.round(x0 + (x1 - x0) * i / steps) + ',' + Math.round(y0 + (y1 - y0) * i / steps), true)
        }
        lastXY = xy
        draw()
      }
    })
    canvas.addEventListener('pointerleave', () => showSquare(null))
    if (st.may_paint) {
      canvas.addEventListener('pointerdown', (ev) => {
        const xy = where(ev)
        if (!xy) return
        if (st.left < 1) { toast(leftLine()); return }
        canvas.setPointerCapture(ev.pointerId)
        stroke = new Map([[xy.join(','), true]])
        lastXY = xy
        draw()
      })
      canvas.addEventListener('pointerup', () => { lastXY = null; send() })
      canvas.addEventListener('pointercancel', () => { stroke = null; lastXY = null; draw() })
    }
  }

  async function poll () {
    if (document.hidden || stroke) return
    try {
      const ch = await api('GET', '/mural/changes?after=' + st.last)
      if (ch.reload) { Object.assign(st, await api('GET', '/mural/wall')); draw(); showTheme(); return }
      Object.assign(st.names, ch.names)
      for (const s of ch.strokes) setSquare(s.x, s.y, s.color, s.by)
      Object.assign(st, { last: ch.last, left: ch.left, most: ch.most, next_in_s: ch.next_in_s, theme: ch.theme })
      showTheme()
      if (ch.strokes.length) draw()
      ui.left.textContent = leftLine()
    } catch (e) {}
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const map = await Beach.start('mural')
    if (!map) return
    const main = document.querySelector('main')
    const z = map.zones.find(x => x.id === zid)
    if (z) zoneName = z.name
    if (z && !z.open) { main.replaceChildren(el('h1', { text: zoneName }), el('p', { text: zoneName + ' is closed right now.' })); return }
    try { await api('POST', '/zones/' + encodeURIComponent(zid) + '/join') } catch (e) {}
    try { st = await api('GET', '/mural/wall') } catch (e) { main.replaceChildren(el('p', { class: 'error', text: e.message })); return }
    render(main)
    setInterval(poll, POLL_MS)
  })
})()
