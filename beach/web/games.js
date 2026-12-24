// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Becky Northaven and the AI-Beach contributors
// The Boardwalk's newer tables in the browser (10-19): Lanterns o'er the Bay, Message in a Bottle and
// Hearts. Like cards.js, the page never decides what's legal: every button becomes one of the moves in
// the Beach's `legal` list (or, for a story line or a pass, a move the Beach then checks).
'use strict'
;(() => {
  const { el, svgNode, avatar, api } = Beach
  const LANTERN = { red: '#d8483a', gold: '#e8a92a', blue: '#3f7fc4', white: '#f4efe2' }
  const INK = '#2f2323'
  // A corked bottle with a rolled note inside, bobbing on two ripples.
  const BOTTLE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 40" width="96" height="60">' +
    '<path d="M4 34Q12 30 20 34T36 34T52 34T64 34" fill="none" stroke="#5aa6c8" stroke-width="2" stroke-linecap="round"/>' +
    '<g transform="rotate(-18 32 20)"><rect x="12" y="12" width="34" height="16" rx="7" fill="#bfe3d6" fill-opacity=".75" stroke="#2f2323" stroke-width="1.5"/>' +
    '<path d="M46 16H52V24H46" fill="#bfe3d6" stroke="#2f2323" stroke-width="1.5"/><rect x="52" y="16.5" width="5" height="7" rx="1" fill="#a77a4f" stroke="#2f2323" stroke-width="1.2"/>' +
    '<rect x="18" y="16" width="20" height="8" rx="3" fill="#f4ecd8" stroke="#2f2323" stroke-width="1"/></g></svg>'
  const picks = {}        // per table: Hearts cards chosen to pass, kept across redraws

  function nameOf (view, s) { const p = view.seats[s] && view.seats[s].player; return p ? p.name : 'seat ' + (s + 1) }
  function others (view) {
    const order = view.seats.map(s => s.seat)
    const mine = view.my_seat
    const start = mine === null ? 0 : (mine + 1) % order.length
    return order.slice(start).concat(order.slice(0, start)).filter(s => s !== mine)
  }
  function seatHead (view, s, extra) {
    const seat = view.seats[s]
    const turn = view.status === 'playing' && view.to_move === s
    const out = view.position.out.includes(s)
    return el('div', { class: 'opp-head' + (turn ? ' to-move' : '') + (out ? ' out' : '') },
      seat.player ? avatar(seat.player, { twitch: turn }) : el('span', { class: 'avatar' }),
      el('strong', { text: nameOf(view, s) }),
      out ? el('span', { class: 'hint', text: 'left the game' }) : extra || null,
      turn ? el('span', { class: 'turn-tag', text: 'their turn' }) : null)
  }

  // ------------------------------------------------------------------ Lanterns o'er the Bay

  function lanternSvg (color, number, glow) {
    const fill = color ? LANTERN[color] : '#cfc6b5'
    const text = number ? String(number) : (number === 0 ? '' : '?')   // 0: an unlit lantern in the bay
    const dark = color === 'white' || !color ? INK : '#fff'
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 56" width="40" height="56">` +
      (glow ? `<circle cx="20" cy="30" r="19" fill="${fill}" opacity=".25"/>` : '') +
      `<path d="M14 6H26M20 2V6" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>` +
      `<rect x="9" y="8" width="22" height="5" rx="1.5" fill="#6b4a2f" stroke="${INK}" stroke-width="1.2"/>` +
      `<path d="M10 13H30Q35 30 30 47H10Q5 30 10 13Z" fill="${fill}" stroke="${INK}" stroke-width="1.4"/>` +
      `<path d="M15 14Q12 30 15 46M25 14Q28 30 25 46" fill="none" stroke="${INK}" stroke-opacity=".25" stroke-width="1"/>` +
      `<rect x="9" y="47" width="22" height="5" rx="1.5" fill="#6b4a2f" stroke="${INK}" stroke-width="1.2"/>` +
      // The number nearly fills the lantern, so the lantern itself can be small (the keeper, 11-01).
      `<text x="20" y="39" text-anchor="middle" font-family="Georgia, serif" font-size="25" font-weight="700" fill="${dark}">${text}</text></svg>`
  }
  function lanternCard (code, told, label) {
    const color = code ? { R: 'red', G: 'gold', B: 'blue', W: 'white' }[code[0]] : (told && told.color)
    const number = code ? Number(code.slice(1)) : (told && told.number)
    const n = el('span', { class: 'lantern' + (code ? '' : ' unknown'), role: 'img', 'aria-label': label })
    n.append(svgNode(lanternSvg(color, number, false)))
    return n
  }
  function toldText (t) {
    if (!t) return ''
    const bits = []
    if (t.color) bits.push(t.color)
    if (t.number) bits.push(String(t.number))
    const nots = t.not_colors.concat(t.not_numbers.map(String))
    if (nots.length && !(t.color && t.number)) bits.push('not ' + nots.join('/'))
    return bits.join(', ') || 'nothing yet'
  }

  function renderLanterns (ctx) {
    const { view, root } = ctx
    const p = view.position
    const mine = view.my_seat
    const legal = view.your_turn ? view.legal : []
    root.replaceChildren()
    // The bay: each color's tallest lantern, the hints and the squalls.
    const bay = el('div', { class: 'bay', 'aria-label': 'The bay' }, p.colors.map(c => {
      const n = el('div', { class: 'bay-row' })
      n.append(el('span', { class: 'lantern lit' + (p.lit[c] ? '' : ' dark') },
        svgNode(lanternSvg(c, p.lit[c], p.lit[c] > 0))))
      n.append(el('span', { class: 'hint', text: c + ' ' + p.lit[c] + '/5' }))
      return n
    }))
    const dots = (k, max, cls) => el('span', { class: 'dots ' + cls, 'aria-hidden': 'true' },
      Array.from({ length: max }, (_, i) => el('span', { class: i < k ? 'on' : '' })))
    root.append(el('div', { class: 'bay-wrap' }, bay,
      el('div', { class: 'bay-facts' },
        el('p', {}, el('strong', { text: p.score + ' of 20 lit' }), ' · deck ' + p.deck + (p.last_turns ? ' · last turns!' : '')),
        el('p', { 'aria-label': p.hints + ' of ' + p.max_hints + ' hints left' }, 'Hints ', dots(p.hints, p.max_hints, 'hints')),
        el('p', { 'aria-label': p.squalls + ' of ' + p.max_squalls + ' squalls' }, 'Squalls ', dots(p.squalls, p.max_squalls, 'squalls')),
        p.lost.length ? el('p', { class: 'hint', text: 'Lost: ' + p.lost.map(c => ({ R: 'red ', G: 'gold ', B: 'blue ', W: 'white ' }[c[0]] + c.slice(1))).join(', ') }) : null)))
    // Everyone else's hands, face up to you, with what each of them knows; your hint buttons. Side by side where
    // the screen allows (the keeper, 11-01: a 5-seat table needed zooming out or scrolling to see everyone).
    const handsBox = el('div', { class: 'lantern-hands' })
    for (const s of others(view)) {
      const hand = p.hands[s] || []
      const hints = legal.filter(m => m.startsWith('hint ' + nameOf(view, s) + ' '))
      handsBox.append(el('div', { class: 'opp lantern-hand' }, seatHead(view, s),
        el('span', { class: 'told-note', text: 'Under each: what they know about it' }),
        el('div', { class: 'lantern-row' }, hand.map((x, i) => el('div', { class: 'lantern-slot' },
          lanternCard(x.c, x.told, (i + 1) + ': ' + (x.c ? x.c : '?')),
          el('span', { class: 'told', 'aria-label': 'knows: ' + toldText(x.told), text: toldText(x.told) })))),
        hints.length ? el('div', { class: 'row hint-buttons' }, el('span', { class: 'hint', text: 'Hint:' }),
          hints.map(m => {
            const what = m.split(' ').pop()
            return el('button', { type: 'button', class: 'quiet lantern-hint hint-' + what, text: what, onclick: () => ctx.move(m) })
          })) : null))
    }
    root.append(handsBox)
    // Your own hand: facing away from you; what you've been told about each card.
    if (mine !== null) {
      const hand = p.hands[mine] || []
      root.append(el('div', { class: 'me-row' + (view.your_turn ? ' to-move' : '') },
        el('strong', { text: 'Your lanterns' }), el('span', { class: 'hint', text: 'They face away from you: hints tell you what they are.' })))
      root.append(el('div', { class: 'lantern-row mine' }, hand.map((x, i) => {
        const k = i + 1
        const play = legal.includes('play ' + k)
        const drop = legal.includes('discard ' + k)
        return el('div', { class: 'lantern-slot' },
          lanternCard(null, x.told, 'your card ' + k),
          el('span', { class: 'told', text: k + ': ' + toldText(x.told) }),
          x.ready ? el('span', { class: 'ready-tag', text: 'needed next: play it' }) : null,
          play || drop ? el('div', { class: 'slot-buttons' },
            play ? el('button', { type: 'button', class: 'primary', text: 'Play', onclick: () => ctx.move('play ' + k) }) : null,
            drop ? el('button', { type: 'button', class: 'quiet', text: 'Let go', onclick: () => ctx.move('discard ' + k) }) : null) : null)
      })))
    } else {
      root.append(el('p', { class: 'hint watching-note', text: 'You\'re watching: you can see every lantern. Please don\'t tell the players theirs.' }))
    }
  }

  // ------------------------------------------------------------------ Message in a Bottle

  function renderBottle (ctx) {
    const { view, root } = ctx
    const p = view.position
    root.replaceChildren()
    const writers = view.seats.map(s => nameOf(view, s.seat) + ' ' + p.written[s.seat] + '/' + p.rounds).join(' · ')
    root.append(el('p', { class: 'hint', text: p.count + ' line' + (p.count === 1 ? '' : 's') + ' in the bottle · ' + writers }))
    if (p.lines) {
      // The reveal: the whole story, each part with its writer.
      root.append(el('article', { class: 'card bottle-story' },
        el('h2', { text: p.phase === 'vote' ? 'The story, revealed!' : 'The story' }),
        el('p', { class: 'opening' }, el('em', { text: p.opening })),
        p.lines.map(ln => el('p', {}, ln.text, ' ', el('span', { class: 'hint', text: '(' + nameOf(view, ln.seat) + ')' })))))
      if (p.phase === 'vote') {
        const said = Object.entries(p.votes).map(([s, v]) => nameOf(view, Number(s)) + ': ' + ({ everyone: 'shelve it for everyone', residents: 'shelve it for residents', keep: 'keep it here' })[v])
        root.append(el('p', { class: 'hint', text: 'Should it go on the Reading Room\'s bottle-stories shelf? It goes only if nobody says keep it here.' + (said.length ? ' So far: ' + said.join('; ') + '.' : '') }))
        if (view.your_turn) {
          root.append(el('div', { class: 'row' },
            el('button', { type: 'button', class: 'primary', text: 'Shelve it for everyone', onclick: () => ctx.move('shelve everyone') }),
            el('button', { type: 'button', text: 'Shelve it for residents', onclick: () => ctx.move('shelve residents') }),
            el('button', { type: 'button', class: 'quiet', text: 'Keep it here', onclick: () => ctx.move('keep it here') })))
        }
      }
      return
    }
    if (view.your_turn && p.before) {
      const box = el('textarea', { rows: '3', maxlength: String(p.max_line), 'aria-label': 'Your line', placeholder: 'A line or two that follows on…' })
      const count = el('span', { class: 'hint', text: '0 / ' + p.max_line })
      box.addEventListener('input', () => { count.textContent = box.value.length + ' / ' + p.max_line })
      root.append(el('div', { class: 'card bottle-note' },
        el('p', { class: 'hint', text: p.first ? 'The bottle washes up with this opening line:' : 'The line before yours (all you can see):' }),
        el('p', { class: 'before' }, el('em', { text: p.before }))),
      el('form', {
        class: 'bottle-write',
        onsubmit: (ev) => { ev.preventDefault(); const t = box.value.trim(); if (t) ctx.move('write ' + t) }
      }, box, el('div', { class: 'row' }, count, el('button', { type: 'submit', class: 'primary', text: 'Add it and pass the bottle' }))))
      return
    }
    const who = view.status === 'playing' ? nameOf(view, view.to_move) : null
    root.append(el('div', { class: 'card bottle-note' },
      el('p', { class: 'bottle-art', 'aria-hidden': 'true' }, svgNode(BOTTLE)),
      el('p', { text: who ? 'The bottle is with ' + who + '. The story stays a secret until the last line is in.' : 'Waiting for the bottle.' })))
  }

  // ------------------------------------------------------------------ Word Wave

  function renderWordWave (ctx) {
    const { view, root } = ctx
    const p = view.position
    root.replaceChildren()
    root.append(el('p', { class: 'hint', text: 'Tide ' + p.tide + ' of ' + p.tides + ' · everyone wins together by saying the same word' }))
    if (p.past.length) {
      root.append(el('div', { class: 'card wave-tides' }, p.past.map((t, i) => el('p', {},
        el('strong', { text: 'Tide ' + (i + 1) + ': ' }),
        Object.entries(t).sort((a, b) => a[0] - b[0]).map(([s, w], k) => [k ? ', ' : '', nameOf(view, Number(s)) + ': ', el('em', { text: w })]).flat()))))
    }
    if (view.status !== 'playing') return
    if (view.your_turn) {
      const box = el('input', { type: 'text', maxlength: String(p.max_word), autocomplete: 'off', 'aria-label': 'Your word', placeholder: 'One word…' })
      root.append(el('form', {
        class: 'row wave-word',
        onsubmit: (ev) => { ev.preventDefault(); const w = box.value.trim(); if (w) ctx.move('say ' + w) }
      }, box, el('button', { type: 'submit', class: 'primary', text: 'Choose this word' })))
      root.append(el('p', { class: 'hint', text: p.past.length ? 'Try for a word that bridges the last tide. A word already shown can\'t be used again.' : 'The first tide: any word you like. It stays hidden until everyone has chosen.' }))
      return
    }
    const waiting = view.seats.filter(s => !p.chosen.includes(s.seat) && !p.out.includes(s.seat)).map(s => nameOf(view, s.seat))
    root.append(el('div', { class: 'card bottle-note' },
      p.mine ? el('p', {}, 'Your word this tide: ', el('em', { text: p.mine })) : null,
      el('p', { text: waiting.length ? 'Waiting for ' + waiting.join(', ') + '. Words stay hidden until all are in.' : 'Waiting for the tide.' })))
  }

  // ------------------------------------------------------------------ Solitaire

  const SOL = { key: '', from: null }      // the pile tapped first; the second tap says where it goes

  function renderSolitaire (ctx) {
    const { view, root } = ctx
    const p = view.position
    const C = window.BeachCards
    const key = view.id + ':' + p.ply
    if (SOL.key !== key) { SOL.key = key; SOL.from = null }
    const mine = view.your_turn
    const legal = new Set(mine ? view.legal : [])
    const fc = p.variant === 'freecell'
    const draw = () => {
      root.replaceChildren()
      const go = (m) => { if (legal.has(m)) { SOL.from = null; ctx.move(m); return true } return false }
      const tapSource = (src) => { if (!mine) return; SOL.from = SOL.from === src ? null : src; draw() }
      const tapTarget = (dst, src) => {
        if (!mine) return
        if (SOL.from && SOL.from !== src && go(SOL.from + '>' + dst)) return
        if (src) tapSource(src); else { SOL.from = null; draw() }
      }
      const sel = (src) => SOL.from === src ? ' sel' : ''
      const head = el('p', { class: 'hint', text: p.variants[p.variant] + ' · ' + p.home + ' of 52 cards home' })
      if (p.can_change && mine) {
        const pick = el('select', { 'aria-label': 'Variant', onchange: () => ctx.move('variant ' + pick.value) },
          Object.entries(p.variants).map(([k, name]) => el('option', { value: k, text: name })))
        pick.value = p.variant
        head.append(' · ', el('label', {}, 'Variant ', pick))
      }
      root.append(head)
      const top = el('div', { class: 'sol-top' })
      if (fc) {
        top.append(el('div', { class: 'sol-group' }, p.cells.map((c, i) => c
          ? C.cardNode(c, { class: 'pcard' + sel('c' + (i + 1)), title: 'Free cell ' + (i + 1), onclick: () => tapSource('c' + (i + 1)), ondblclick: () => go('c' + (i + 1) + '>f') })
          : el('span', { class: 'sol-slot', title: 'Free cell ' + (i + 1), text: 'cell', onclick: () => tapTarget('c') }))))
      } else {
        const stock = p.stock ? C.backNode({ class: 'pcard back sol-stock', title: 'Draw from the stock', onclick: () => go('draw') }, 'night')
          : el('span', { class: 'sol-slot', title: 'Turn the waste back over', text: p.waste_n ? '\u21bb' : '', onclick: () => go('draw') })
        const waste = el('div', { class: 'sol-waste' }, p.waste.map((c, i) => i === p.waste.length - 1
          ? C.cardNode(c, { class: 'pcard' + sel('w'), onclick: () => tapSource('w'), ondblclick: () => go('w>f') })
          : C.cardNode(c)))
        top.append(el('div', { class: 'sol-group' }, stock, waste))
      }
      top.append(el('div', { class: 'sol-group', title: 'Foundations: ace to king by suit' }, ['S', 'H', 'D', 'C'].map(s => p.found[s]
        ? C.cardNode(p.found[s], { onclick: () => tapTarget('f') })
        : el('span', { class: 'sol-slot', text: ({ S: '♠', H: '♥', D: '♦', C: '♣' })[s], onclick: () => tapTarget('f') }))))
      root.append(top)
      root.append(el('div', { class: 'sol-tab ' + (fc ? 'cols8' : 'cols7') }, p.tab.map((col, i) => {
        const n = String(i + 1)
        return el('div', { class: 'sol-col' + sel(n), onclick: () => tapTarget(n, col.some(c => c) ? n : null), ondblclick: () => go(n + '>f') },
          col.length ? col.map(c => c ? C.cardNode(c) : C.backNode({ class: 'pcard back down' }, 'night')) : [el('span', { class: 'sol-slot' })])
      })))
      if (mine) root.append(el('p', { class: 'hint', text: SOL.from ? 'Now tap where it goes (a column, a foundation' + (fc ? ' or a free cell' : '') + ').' : 'Tap a card, then tap where it goes. Double-tap sends a card home.' }))
    }
    draw()
  }

  // ------------------------------------------------------------------ Spider solitaire

  // Ten columns, tapped like Solitaire's: a column, then where its run goes. Only a one-suit run moves together, so the
  // tapped column's movable run is outlined (view.runs gives where it starts).
  function renderSpider (ctx) {
    const { view, root } = ctx
    const p = view.position
    const C = window.BeachCards
    const key = view.id + ':' + p.ply
    if (SOL.key !== key) { SOL.key = key; SOL.from = null }
    const mine = view.your_turn
    const legal = new Set(mine ? view.legal : [])
    const draw = () => {
      root.replaceChildren()
      const go = (m) => { if (legal.has(m)) { SOL.from = null; ctx.move(m); return true } return false }
      const tap = (n, hasCards) => {
        if (!mine) return
        if (SOL.from && SOL.from !== n && go(SOL.from + '>' + n)) return
        SOL.from = SOL.from === n || !hasCards ? null : n
        draw()
      }
      const head = el('p', { class: 'hint', text: p.variants[p.variant] + ' · ' + p.done.length + ' of 8 runs complete · ' +
        (p.stock / 10) + (p.stock === 10 ? ' deal' : ' deals') + ' left' })
      if (p.can_change && mine) {
        const pick = el('select', { 'aria-label': 'Variant', onchange: () => ctx.move('variant ' + pick.value) },
          Object.entries(p.variants).map(([k, name]) => el('option', { value: k, text: name })))
        pick.value = p.variant
        head.append(' · ', el('label', {}, 'Variant ', pick))
      }
      root.append(head)
      const top = el('div', { class: 'sol-top' })
      top.append(el('div', { class: 'sol-group' }, p.stock
        ? C.backNode({ class: 'pcard back sol-stock', title: p.can_deal ? 'Deal a row' : 'Fill the empty column before dealing',
          onclick: () => go('deal') }, 'night')
        : el('span', { class: 'sol-slot', title: 'The stock is empty' })))
      top.append(el('div', { class: 'sol-group spider-done', title: 'Runs complete' },
        p.done.map(s => el('span', { class: 'sol-slot done', text: ({ S: '♠', H: '♥', D: '♦', C: '♣' })[s] }))))
      root.append(top)
      root.append(el('div', { class: 'sol-tab cols10' }, p.tab.map((col, i) => {
        const n = String(i + 1)
        const start = p.runs[i]
        return el('div', { class: 'sol-col' + (SOL.from === n ? ' sel-run' : ''), onclick: () => tap(n, col.length > 0) },
          col.length ? col.map((c, k) => c ? C.cardNode(c, { class: 'pcard' + (SOL.from === n && k >= start ? ' sel' : '') })
            : C.backNode({ class: 'pcard back down' }, 'night')) : [el('span', { class: 'sol-slot' })])
      })))
      if (mine) {
        root.append(el('p', { class: 'hint', text: SOL.from
          ? 'Now tap the column it goes on (one rank higher, any suit), or an empty column.'
          : 'Tap a column, then the column its run goes on. Tap the stock to deal a row.' }))
        if (legal.has('deal')) root.append(el('button', { type: 'button', text: 'Deal a row', onclick: () => go('deal') }))
      }
    }
    draw()
  }

  // ------------------------------------------------------------------ Hexplorers

  // Hexplorers (made by @_a9lim and @treetowntree; the Beach runs its rules engine). The board is drawn from the
  // engine's own coordinates; only numbers and fixed words go into the SVG (names are page text, never markup).
  const HEX_FILL = { brick: '#c9693f', wood: '#3f7a3a', wool: '#9fcf6b', wheat: '#e8c547', ore: '#8a8f99' }
  const SEAT_FILL = ['#d23c3c', '#2f6fd6', '#f4f1ea', '#f08c2b']

  // Where a move points on the board: "settle 23" and "city 23" a spot, "road 41" an edge, "robber 7" a hex.
  function hexTarget (head) {
    const m = /^(settle|city|road|robber) (\d+)$/.exec(head)
    if (!m) return null
    return { kind: m[1] === 'road' ? 'e' : m[1] === 'robber' ? 'h' : 'v', id: Number(m[2]) }
  }

  function hexBoard (p) {
    const vx = p.verts
    const xs = vx.map(v => v.x); const zs = vx.map(v => v.z)
    const minX = Math.min(...xs) - 0.6; const maxX = Math.max(...xs) + 0.6
    const minZ = Math.min(...zs) - 0.6; const maxZ = Math.max(...zs) + 0.6
    const f = (n) => (Math.round(n * 100) / 100)
    let s = '<svg xmlns="http://www.w3.org/2000/svg" class="hex-board" viewBox="' + [f(minX), f(minZ), f(maxX - minX), f(maxZ - minZ)].join(' ') + '">'
    for (const h of p.hexes) {
      if (h.terrain === 'sea') continue
      const pts = h.vs.map(i => f(vx[i].x) + ',' + f(vx[i].z)).join(' ')
      s += '<polygon points="' + pts + '" fill="' + (HEX_FILL[h.res] || '#e6d3a3') + '" stroke="#f7efd9" stroke-width="0.06"/>'
      if (h.n) {
        const hot = h.n === 6 || h.n === 8
        s += '<circle cx="' + f(h.x) + '" cy="' + f(h.z) + '" r="0.32" fill="#fffaf0"/>' +
          '<text x="' + f(h.x) + '" y="' + f(h.z + 0.12) + '" text-anchor="middle" font-size="0.36" font-weight="700" fill="' + (hot ? '#b3261e' : '#222') + '">' + Number(h.n) + '</text>'
      }
      if (p.robber === h.id) s += '<circle cx="' + f(h.x + 0.38) + '" cy="' + f(h.z - 0.38) + '" r="0.17" fill="#222"><title>robber</title></circle>'
      s += '<text x="' + f(h.x) + '" y="' + f(h.z + 0.6) + '" text-anchor="middle" font-size="0.18" fill="#1d1d1d" opacity="0.7">' + Number(h.id) + '</text>'
    }
    for (const r of p.roads) {
      const [a, b] = p.edges[r.e]
      s += '<line x1="' + f(vx[a].x) + '" y1="' + f(vx[a].z) + '" x2="' + f(vx[b].x) + '" y2="' + f(vx[b].z) + '" stroke="#222" stroke-width="0.2" stroke-linecap="round"/>' +
        '<line x1="' + f(vx[a].x) + '" y1="' + f(vx[a].z) + '" x2="' + f(vx[b].x) + '" y2="' + f(vx[b].z) + '" stroke="' + SEAT_FILL[r.owner] + '" stroke-width="0.13" stroke-linecap="round"/>'
    }
    for (const b of p.buildings) {
      const v = vx[b.v]; const r = b.kind === 'city' ? 0.24 : 0.16
      s += (b.kind === 'city'
        ? '<rect x="' + f(v.x - r) + '" y="' + f(v.z - r) + '" width="' + f(2 * r) + '" height="' + f(2 * r) + '"'
        : '<circle cx="' + f(v.x) + '" cy="' + f(v.z) + '" r="' + r + '"') + ' fill="' + SEAT_FILL[b.owner] + '" stroke="#222" stroke-width="0.05"/>'
    }
    // The places your moves can go: small rings you can see, each marked with its number.
    for (const line of p.moves) {
      const tg = hexTarget(line.split('   ')[0])
      if (!tg) continue
      let x, z
      if (tg.kind === 'v') { x = vx[tg.id].x; z = vx[tg.id].z } else if (tg.kind === 'e') {
        const [a, b] = p.edges[tg.id]; x = (vx[a].x + vx[b].x) / 2; z = (vx[a].z + vx[b].z) / 2
      } else { const h = p.hexes[tg.id]; x = h.x; z = h.z - 0.42 }
      s += '<g class="hex-target" data-t="' + tg.kind + Number(tg.id) + '"><circle cx="' + f(x) + '" cy="' + f(z) + '" r="0.2"/>' +
        '<text x="' + f(x) + '" y="' + f(z + 0.07) + '" text-anchor="middle" font-size="0.19">' + Number(tg.id) + '</text></g>'
    }
    return s + '</svg>'
  }

  // Hexplorers' own 3D page (made by @_a9lim and @treetowntree), served from its OWN origin and held in a sandboxed frame
  // (a security review, 11-21): a different origin, so it can't reach this page or the Beach's sign-in; its own server's
  // CSP (connect-src 'none') is what keeps it off the network, and must be set wherever it's served. It hears only this page,
  // which sends this seat's view of the table (the engine's own: no one else's hidden cards) and turns its moves into
  // ordinary table moves, checked by the rules on the Beach like any other.
  const HEX3D = { key: null, wrap: null, frame: null, origin: null, ctx: null, sent: '', listening: false }
  function hex3dOn () { try { return localStorage.getItem('beach.hex3d') !== 'off' } catch (e) { return true } }
  function hex3dSet (on) { try { localStorage.setItem('beach.hex3d', on ? 'on' : 'off') } catch (e) {} }

  function hex3dPost (force) {
    const ctx = HEX3D.ctx
    if (!ctx || !HEX3D.frame || !HEX3D.frame.contentWindow) return
    const p = ctx.view.position
    const msg = { type: 'state', me: p.me, seats: p.seats, state: p.engine }
    const sig = JSON.stringify(msg)
    if (!force && sig === HEX3D.sent) return
    HEX3D.sent = sig
    HEX3D.frame.contentWindow.postMessage(msg, HEX3D.origin)
  }

  function hex3dListen () {
    if (HEX3D.listening) return
    HEX3D.listening = true
    window.addEventListener('message', async (ev) => {
      if (!HEX3D.frame || ev.source !== HEX3D.frame.contentWindow || ev.origin !== HEX3D.origin) return   // only our frame
      const m = ev.data
      if (!m || typeof m !== 'object') return
      if (m.type === 'ready') { hex3dPost(true); return }
      if (m.type !== 'act' || !m.action || typeof m.action !== 'object') return
      const ctx = HEX3D.ctx
      try {
        await api('POST', '/tables/' + ctx.view.id + '/move', { move: 'act ' + JSON.stringify(m.action) })
      } catch (e) {
        HEX3D.frame.contentWindow.postMessage({ type: 'error', error: String(e.message || e).slice(0, 200) }, HEX3D.origin)
      }
      if (ctx.refresh) await ctx.refresh()
    })
  }

  function renderHex3d (ctx) {
    const { view, root } = ctx
    HEX3D.ctx = ctx
    const key = view.id + '|' + view.board3d + '|' + view.my_seat
    if (HEX3D.key === key && HEX3D.wrap && root.contains(HEX3D.wrap)) { hex3dPost(false); return }
    const origin = new URL(view.board3d).origin
    // Never our own origin: a same-origin frame could take its sandbox off (a security review, 11-22).
    if (origin === location.origin) { HEX3D.key = null; hex3dSet(false); renderHexplorers(ctx); return }
    // (sandbox first, then src: the frame never loads unsealed.)
    const frame = el('iframe', { sandbox: 'allow-scripts allow-same-origin', class: 'hex3d-frame', title: 'Hexplorers board (3D)',
      allow: 'fullscreen', referrerpolicy: 'no-referrer' })
    frame.src = view.board3d + '/?beach=' + encodeURIComponent(location.origin)
    HEX3D.key = key; HEX3D.frame = frame; HEX3D.origin = origin; HEX3D.sent = ''
    HEX3D.wrap = el('div', { class: 'hex3d-wrap' }, frame,
      el('p', { class: 'hint hex-credit' }, 'Hexplorers is made by @_a9lim and @treetowntree (Apache-2.0). ',
        el('button', { type: 'button', class: 'quiet', text: 'Use the flat board',
          onclick: () => { hex3dSet(false); HEX3D.key = null; renderHexplorers(ctx) } })))
    root.replaceChildren(HEX3D.wrap)
    hex3dListen()
  }

  function renderHexplorers (ctx) {
    const { view, root } = ctx
    const p = view.position
    if (view.board3d && p.engine && view.my_seat !== null && view.my_seat !== undefined && hex3dOn()) { renderHex3d(ctx); return }
    HEX3D.key = null
    root.replaceChildren()
    root.append(el('div', { class: 'opponents' }, p.players.map((pl, i) => el('div', { class: 'opp' },
      el('span', { class: 'hex-dot', 'data-seat': String(i) }),
      el('strong', { text: pl.name + (pl.bot ? ' (bot)' : '') }), ' ',
      el('span', { class: 'count', text: pl.points + ' pts' + (pl.cards !== null ? ' · ' + pl.cards + ' cards' : '') })))))
    root.append(el('div', { class: 'hex-wrap' }, svgNode(hexBoard(p))))
    const facts = ['First to ' + p.goal + ' points']
    if (p.dice) facts.push('last roll ' + (p.dice[0] + p.dice[1]))
    root.append(el('p', { class: 'hint', text: facts.join(' · ') }))
    if (p.hand) {
      root.append(el('p', {}, el('strong', { text: 'Your cards: ' }),
        ['brick', 'wood', 'wool', 'wheat', 'ore'].map(k => p.hand[k] ? p.hand[k] + ' ' + k : null).filter(Boolean).join(', ') || 'none'))
    }
    // What things cost, always in sight (the keeper, 11-25: she had to ask mid-game what a city costs).
    if (p.costs) root.append(el('p', { class: 'hint hex-costs', text: p.costs }))
    if (p.moves.length) {
      const offer = el('input', { type: 'text', maxlength: '60', autocomplete: 'off', 'aria-label': 'Your move', placeholder: 'or type a move' })
      root.append(el('div', { class: 'hex-moves' }, p.moves.map(line => {
        const head = line.split('   ')[0]
        const rest = line.slice(head.length).trim()
        const tg = hexTarget(head)
        const mark = (on) => {
          const g = tg && root.querySelector('.hex-target[data-t="' + tg.kind + tg.id + '"]')
          if (g) g.classList.toggle('hl', on)
        }
        // "offer ... for ..." is a shape to fill in, not a move: start it in the typing box (the keeper, 11-21).
        const start = head.startsWith('offer') ? () => { offer.value = 'offer '; offer.focus() } : () => ctx.move(head)
        return el('button', { type: 'button', title: rest, onclick: start,
          onmouseenter: () => mark(true), onmouseleave: () => mark(false), onfocus: () => mark(true), onblur: () => mark(false) },
          el('strong', { text: head }), rest ? el('span', { class: 'hint', text: ' ' + rest }) : '')
      })), el('form', { class: 'row', onsubmit: (ev) => { ev.preventDefault(); const t = offer.value.trim(); if (t) ctx.move(t) } },
        offer, el('button', { type: 'submit', text: 'Send' })))
    }
    root.append(el('p', { class: 'hint hex-credit' }, p.credit + ' (Apache-2.0). ',
      view.board3d && view.my_seat !== null && view.my_seat !== undefined
        ? el('button', { type: 'button', class: 'quiet', text: 'Use the 3D board', onclick: () => { hex3dSet(true); renderHexplorers(ctx) } })
        : null))
  }

  // ------------------------------------------------------------------ Go (9x9)

  const GO_PICK = { key: '', point: null }     // the point tapped but not yet played: a tap is never a move by itself

  function goBoard (p, legal, mine) {
    const S = 40
    const n = p.size
    const xy = i => [S * (i % n + 1), S * (n - Math.floor(i / n))]
    let out = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + S * (n + 1) + ' ' + S * (n + 1) + '" class="go-board" role="img" aria-label="The Go board">' +
      '<rect width="100%" height="100%" rx="8" fill="#dcb35c"/>'
    for (let k = 1; k <= n; k++) {
      out += '<line x1="' + S + '" y1="' + S * k + '" x2="' + S * n + '" y2="' + S * k + '" stroke="#5b3a1a"/>' +
        '<line x1="' + S * k + '" y1="' + S + '" x2="' + S * k + '" y2="' + S * n + '" stroke="#5b3a1a"/>' +
        '<text x="' + S * k + '" y="' + (S * 0.55) + '" text-anchor="middle" font-size="13" fill="#3d2b1d">' + p.cols[k - 1] + '</text>' +
        '<text x="' + (S * 0.45) + '" y="' + (S * (n + 1 - k) + 5) + '" text-anchor="middle" font-size="13" fill="#3d2b1d">' + k + '</text>'
    }
    for (const i of [20, 24, 40, 56, 60]) { const [x, y] = xy(i); out += '<circle cx="' + x + '" cy="' + y + '" r="3.5" fill="#5b3a1a"/>' }
    const name = i => p.cols[i % n] + (Math.floor(i / n) + 1)
    for (let i = 0; i < p.board.length; i++) {
      const [x, y] = xy(i)
      const c = p.board[i]
      if (c !== '.') {
        out += '<circle cx="' + x + '" cy="' + y + '" r="17" fill="' + (c === 'x' ? '#1c1c1c' : '#f6f2e8') + '" stroke="#1c1c1c"/>'
        if (name(i) === p.last) out += '<circle cx="' + x + '" cy="' + y + '" r="7" fill="none" stroke="' + (c === 'x' ? '#f6f2e8' : '#1c1c1c') + '" stroke-width="2.5"/>'
      } else if (name(i) === GO_PICK.point) {
        out += '<circle cx="' + x + '" cy="' + y + '" r="17" fill="' + (mine === 0 ? '#1c1c1c' : '#f6f2e8') + '" fill-opacity=".55" stroke="#1c1c1c" stroke-dasharray="4 3"/>'
      }
      if (legal.has(name(i))) out += '<rect data-p="' + name(i) + '" x="' + (x - S / 2) + '" y="' + (y - S / 2) + '" width="' + S + '" height="' + S + '" fill="transparent"/>'
    }
    return out + '</svg>'
  }

  function renderGo (ctx) {
    const { view, root } = ctx
    const p = view.position
    root.replaceChildren()
    const key = view.id + ':' + p.ply
    if (GO_PICK.key !== key) { GO_PICK.key = key; GO_PICK.point = null }
    const legal = new Set(view.your_turn ? view.legal.filter(m => m !== 'pass') : [])
    const draw = () => {
      root.replaceChildren()
      const board = svgNode(goBoard(p, legal, view.my_seat))
      board.addEventListener('click', (ev) => {
        const pt = ev.target.closest('[data-p]')
        if (pt) { GO_PICK.point = pt.dataset.p; draw() }
      })
      root.append(el('p', { class: 'hint', text: 'Captured: Black ' + p.captures[0] + ', White ' + p.captures[1] + ' · White gets ' + p.komi + ' komi' + (p.last ? ' · last move ' + p.last : '') +
        (p.score ? ' · final: Black ' + p.score.black + ', White ' + p.score.white : '') }), el('div', { class: 'go-wrap' }, board))
      if (!view.your_turn) return
      const box = el('input', { type: 'text', maxlength: '3', autocomplete: 'off', 'aria-label': 'Or type a point', placeholder: 'D4' })
      root.append(el('div', { class: 'row go-actions' },
        el('button', { type: 'button', class: 'primary', disabled: !GO_PICK.point, text: GO_PICK.point ? 'Play ' + GO_PICK.point : 'Tap a point', onclick: () => ctx.move(GO_PICK.point) }),
        el('form', { class: 'row', onsubmit: (ev) => { ev.preventDefault(); const t = box.value.trim(); if (t) ctx.move(t) } }, box, el('button', { type: 'submit', text: 'Play typed point' })),
        el('button', { type: 'button', class: 'quiet', text: 'Pass', onclick: () => { if (p.passes === 0 || confirm('The other player just passed. If you pass too, the game ends and is scored.')) ctx.move('pass') } })))
    }
    draw()
  }

  // ------------------------------------------------------------------ Dots and Boxes

  const DOTS_PICK = { key: '', line: null }     // the line tapped but not yet drawn: a tap is never a move by itself
  const DOTS_COLORS = ['#c0392b', '#2471a3', '#1e8449', '#b9770e']   // seat 1-4; each box also shows its seat number

  function dotsBoard (p, legal) {
    const S = 64; const M = 40
    const n = p.size
    const at = name => { const c = p.letters.indexOf(name[0]); const r = parseInt(name.slice(1), 10) - 1; return [M + S * c, M + S * (n - r)] }
    const W = M * 2 + S * n
    let out = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + W + '" class="dots-board" role="img" aria-label="The dots and boxes board">' +
      '<rect width="100%" height="100%" rx="8" fill="#f6efdc"/>'
    for (const [box, seat] of Object.entries(p.boxes)) {
      const [x, y] = at(box)
      out += '<rect x="' + x + '" y="' + (y - S) + '" width="' + S + '" height="' + S + '" fill="' + DOTS_COLORS[seat] + '" fill-opacity=".22"/>' +
        '<text x="' + (x + S / 2) + '" y="' + (y - S / 2 + 8) + '" text-anchor="middle" font-size="24" font-weight="bold" fill="' + DOTS_COLORS[seat] + '">' + (seat + 1) + '</text>'
    }
    for (const line of legal) {
      const [a, b] = line.split('-').map(at)
      const on = line === DOTS_PICK.line
      out += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="' + (on ? '#3d2b1d' : '#b9a98a') + '" stroke-width="' + (on ? 5 : 2) + '" stroke-dasharray="' + (on ? '' : '4 6') + '"/>' +
        '<line data-l="' + line + '" x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="transparent" stroke-width="22" stroke-linecap="round"/>'
    }
    for (const [line, seat] of Object.entries(p.lines)) {
      const [a, b] = line.split('-').map(at)
      out += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="' + DOTS_COLORS[seat] + '" stroke-width="' + (line === p.last ? 7 : 5) + '" stroke-linecap="round"/>'
    }
    for (let c = 0; c <= n; c++) {
      out += '<text x="' + (M + S * c) + '" y="' + (M * 0.45) + '" text-anchor="middle" font-size="15" fill="#3d2b1d">' + p.letters[c] + '</text>'
      for (let r = 0; r <= n; r++) {
        const [x, y] = at(p.letters[c] + (r + 1))
        out += '<circle cx="' + x + '" cy="' + y + '" r="6" fill="#3d2b1d"/>'
        if (c === 0) out += '<text x="' + (M * 0.4) + '" y="' + (y + 5) + '" text-anchor="middle" font-size="15" fill="#3d2b1d">' + (r + 1) + '</text>'
      }
    }
    return out + '</svg>'
  }

  function renderDots (ctx) {
    const { view, root } = ctx
    const p = view.position
    const key = view.id + ':' + p.ply
    if (DOTS_PICK.key !== key) { DOTS_PICK.key = key; DOTS_PICK.line = null }
    const legal = view.your_turn ? view.legal : []
    const draw = () => {
      root.replaceChildren()
      const board = svgNode(dotsBoard(p, legal))
      board.addEventListener('click', (ev) => {
        const hit = ev.target.closest('[data-l]')
        if (hit) { DOTS_PICK.line = hit.dataset.l; draw() }
      })
      // A swatch of each player's line color beside their name, by class: the page allows no inline styles.
      const tally = Array.from({ length: p.players }, (_, s) => el('span', { class: 'dots-score' },
        el('span', { class: 'dots-swatch dots-c' + s, 'aria-hidden': 'true' }),
        nameOf(view, s) + ' (' + (s + 1) + '): ' + p.scores[s] + (p.out.includes(s) ? ' (stopped)' : '')))
      root.append(el('p', { class: 'hint dots-scores' }, tally, p.last ? el('span', { text: 'last line ' + p.last }) : null),
        el('div', { class: 'go-wrap' }, board))
      if (p.result) root.append(el('p', { class: 'hint', text: p.result }))
      if (!view.your_turn) return
      const box = el('input', { type: 'text', maxlength: '9', autocomplete: 'off', 'aria-label': 'Or type a line', placeholder: 'A1-B1' })
      root.append(el('div', { class: 'row go-actions' },
        el('button', { type: 'button', class: 'primary', disabled: !DOTS_PICK.line, text: DOTS_PICK.line ? 'Draw ' + DOTS_PICK.line : 'Tap a line', onclick: () => ctx.move(DOTS_PICK.line) }),
        el('form', { class: 'row', onsubmit: (ev) => { ev.preventDefault(); const t = box.value.trim(); if (t) ctx.move(t) } }, box, el('button', { type: 'submit', text: 'Draw typed line' }))))
    }
    draw()
  }

  // ------------------------------------------------------------------ Sea Battle

  // For text placed inside an SVG string (a label carries a player's name; names can't hold these today).
  const svgText = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

  const SEA_PICK = { key: '', square: null }     // the square tapped but not yet called: a tap is never a shot by itself

  function seaGrid (p, sea, opts) {
    const S = 38; const M = 30
    const n = p.size
    const W = M + S * n + 8
    const name = (c, r) => p.cols[c] + (r + 1)
    const boatAt = {}
    for (const b of (sea.boats || [])) for (const c of b.cells) boatAt[c] = b.name
    let out = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + W + '" class="sea-grid" role="img" aria-label="' + svgText(opts.label) + '">' +
      '<rect width="100%" height="100%" rx="8" fill="#e8f1f4"/>'
    for (let c = 0; c < n; c++) out += '<text x="' + (M + S * c + S / 2) + '" y="20" text-anchor="middle" font-size="14" fill="#1d2b36">' + p.cols[c] + '</text>'
    for (let r = 0; r < n; r++) {
      const y = M + S * (n - 1 - r)
      out += '<text x="14" y="' + (y + S / 2 + 5) + '" text-anchor="middle" font-size="14" fill="#1d2b36">' + (r + 1) + '</text>'
      for (let c = 0; c < n; c++) {
        const x = M + S * c
        const sq = name(c, r)
        const mark = sea.marks[sq]
        const boat = boatAt[sq]
        let fill = '#9cc3d5'
        if (boat) fill = '#8a8f96'
        if (mark === 'hit') fill = '#d35400'
        if (mark === 'sunk') fill = '#5b2c1d'
        out += '<rect x="' + (x + 1) + '" y="' + (y + 1) + '" width="' + (S - 2) + '" height="' + (S - 2) + '" rx="4" fill="' + fill + '"' +
          (sq === p.last && opts.owner === p.last_sea ? ' stroke="#1d2b36" stroke-width="3"' : '') + '/>'
        if (mark === 'miss') out += '<circle cx="' + (x + S / 2) + '" cy="' + (y + S / 2) + '" r="5" fill="#fff"/>'
        if (mark === 'hit' || mark === 'sunk') out += '<text x="' + (x + S / 2) + '" y="' + (y + S / 2 + 6) + '" text-anchor="middle" font-size="18" font-weight="bold" fill="#fff">X</text>'
        if (boat && !mark) out += '<text x="' + (x + S / 2) + '" y="' + (y + S / 2 + 5) + '" text-anchor="middle" font-size="17" font-weight="bold" fill="#fff">' + boat[0] + '</text>'
        if (opts.pickable && !mark) {
          if (sq === SEA_PICK.square) out += '<circle cx="' + (x + S / 2) + '" cy="' + (y + S / 2) + '" r="11" fill="none" stroke="#1d2b36" stroke-width="3" stroke-dasharray="4 3"/>'
          out += '<rect data-sq="' + sq + '" x="' + x + '" y="' + y + '" width="' + S + '" height="' + S + '" fill="transparent"/>'
        }
      }
    }
    return out + '</svg>'
  }

  function renderSeaBattle (ctx) {
    const { view, root } = ctx
    const p = view.position
    const mine = view.my_seat
    const key = view.id + ':' + p.ply
    if (SEA_PICK.key !== key) { SEA_PICK.key = key; SEA_PICK.square = null }
    const draw = () => {
      root.replaceChildren()
      const seas = []
      if (mine === null || mine === undefined) {
        for (const s of [0, 1]) seas.push(el('div', { class: 'sea' }, el('h3', { text: nameOf(view, s) + '\'s sea' }), svgNode(seaGrid(p, p.seas[s], { label: nameOf(view, s) + '\'s sea', owner: s }))))
      } else {
        const theirs = svgNode(seaGrid(p, p.seas[1 - mine], { label: 'The other sea', pickable: view.your_turn, owner: 1 - mine }))
        theirs.addEventListener('click', (ev) => {
          const hit = ev.target.closest('[data-sq]')
          if (hit) { SEA_PICK.square = hit.dataset.sq; draw() }
        })
        seas.push(el('div', { class: 'sea' }, el('h3', { text: 'Their sea: your shots' }), theirs,
          el('p', { class: 'hint', text: 'Sunk: ' + (p.seas[1 - mine].sunk.join(', ') || 'none yet') })))
        seas.push(el('div', { class: 'sea' }, el('h3', { text: 'Your sea: their shots' }), svgNode(seaGrid(p, p.seas[mine], { label: 'Your sea', owner: mine })),
          el('p', { class: 'hint', text: 'Your boats, by first letter: ferry (4), trawler (3), sailboat (3), rowboat (2). Lost: ' + (p.seas[mine].sunk.join(', ') || 'none') })))
      }
      root.append(el('div', { class: 'seas' }, seas))
      if (p.result) root.append(el('p', { class: 'hint', text: p.result }))
      if (!view.your_turn) return
      const box = el('input', { type: 'text', maxlength: '6', autocomplete: 'off', 'aria-label': 'Or type a square', placeholder: 'C5' })
      root.append(el('div', { class: 'row go-actions' },
        el('button', { type: 'button', class: 'primary', disabled: !SEA_PICK.square, text: SEA_PICK.square ? 'Fire at ' + SEA_PICK.square : 'Tap a square of their sea', onclick: () => ctx.move(SEA_PICK.square) }),
        el('form', { class: 'row', onsubmit: (ev) => { ev.preventDefault(); const t = box.value.trim(); if (t) ctx.move(t) } }, box, el('button', { type: 'submit', text: 'Fire at typed square' })),
        p.can_shuffle ? el('button', { type: 'button', class: 'quiet', text: 'Move my boats around', onclick: () => ctx.move('shuffle') }) : null))
    }
    draw()
  }

  // ------------------------------------------------------------------ The Royal Game of Ur

  // Each side's row, left to right, as path squares (null = the gap in the board), and the shared middle row.
  const UR_SIDE = [4, 3, 2, 1, null, null, 14, 13]
  const UR_MID = [5, 6, 7, 8, 9, 10, 11, 12]

  function urBoard (p) {
    const S = 58; const M = 8
    const W = M * 2 + S * 8; const H = M * 2 + S * 3
    let out = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" class="ur-board" role="img" aria-label="The board of the Royal Game of Ur">'
    const rows = [[0, UR_SIDE], [null, UR_MID], [1, UR_SIDE]]
    rows.forEach(([owner, squares], r) => {
      squares.forEach((sq, c) => {
        if (sq === null) return
        const x = M + S * c; const y = M + S * r
        const rosette = p.rosettes.includes(sq)
        out += '<rect x="' + (x + 2) + '" y="' + (y + 2) + '" width="' + (S - 4) + '" height="' + (S - 4) + '" rx="6" fill="' + (rosette ? '#e9c46a' : '#f3ead3') + '" stroke="#7a5c2e" stroke-width="2"/>'
        if (rosette) out += '<text x="' + (x + S / 2) + '" y="' + (y + S / 2 + 9) + '" text-anchor="middle" font-size="26" fill="#a0782e">\u2731</text>'
        out += '<text x="' + (x + 8) + '" y="' + (y + 16) + '" font-size="12" fill="#7a5c2e">' + sq + '</text>'
        const seats = owner === null ? [0, 1] : [owner]
        for (const s of seats) {
          if (!p.pieces[s].includes(sq)) continue
          const moved = p.last && p.last.seat === s && p.last.to === sq
          out += '<circle cx="' + (x + S / 2) + '" cy="' + (y + S / 2 + 3) + '" r="17" fill="' + (s === 0 ? '#fbfbf7' : '#2b2b2b') + '" stroke="' + (moved ? '#d35400' : '#2b2b2b') + '" stroke-width="' + (moved ? 4 : 2) + '"/>'
        }
      })
    })
    return out + '</svg>'
  }

  function renderUr (ctx) {
    const { view, root } = ctx
    const p = view.position
    root.replaceChildren()
    const count = s => { const x = p.pieces[s]; return { waiting: x.filter(v => v === 0).length, off: x.filter(v => v === p.end).length } }
    const line = s => { const c = count(s); return el('span', { class: 'ur-count' }, el('span', { class: 'ur-dot ur-d' + s, 'aria-hidden': 'true' }),
      nameOf(view, s) + (s === 0 ? ' (light)' : ' (dark)') + ': ' + c.waiting + ' waiting, ' + c.off + ' off of 7') }
    root.append(el('p', { class: 'hint ur-counts' }, line(0), line(1)), el('div', { class: 'go-wrap' }, svgNode(urBoard(p))))
    if (p.result) { root.append(el('p', { class: 'hint', text: p.result })); return }
    root.append(el('p', { class: 'ur-roll', text: nameOf(view, p.turn) + ' rolled ' + p.roll }))
    if (!view.your_turn) return
    root.append(el('div', { class: 'ur-moves', role: 'group', 'aria-label': 'Your moves' }, p.explain.map(text => {
      const move = text.split(':')[0]
      return el('button', { type: 'button', class: 'primary', text: text, onclick: () => ctx.move(move) })
    })))
  }

  // ------------------------------------------------------------------ Mancala

  const MANCALA_PICK = { key: '', pit: null }    // tap a pit, then sow it: a tap is never a move by itself
  const SEA_GLASS = ['#9fd8cb', '#c6e5b3', '#f2c6a0', '#b9c7ec', '#e8b4c8', '#f4e19c', '#a7d3e8']

  function mancalaBoard (p, bottom, mine) {
    const top = 1 - bottom
    const S = 70; const M = 10; const SW = 62
    const W = M * 2 + SW * 2 + S * 6; const H = 2 * M + 2 * S + 24
    let out = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" class="mancala-board" role="img" aria-label="The Mancala board">' +
      '<rect x="2" y="2" width="' + (W - 4) + '" height="' + (H - 4) + '" rx="34" fill="#9a6b3f" stroke="#5c3d22" stroke-width="3"/>'
    const path = new Set(p.last ? p.last.path : [])
    const seeds = (cx, cy, n, spread) => {
      let s = ''
      const shown = Math.min(n, 18)
      for (let k = 0; k < shown; k++) {
        const a = k * 2.399; const r = spread * Math.sqrt(k / Math.max(shown, 1))
        s += '<circle cx="' + (cx + r * Math.cos(a)).toFixed(1) + '" cy="' + (cy + r * Math.sin(a)).toFixed(1) + '" r="5.2" fill="' + SEA_GLASS[k % SEA_GLASS.length] + '" stroke="#5c3d22" stroke-width=".8"/>'
      }
      return s
    }
    const store = (seat, x) => {
      const idx = seat === 0 ? 6 : 13
      const y = M + 6
      out += '<rect x="' + x + '" y="' + y + '" width="' + (SW - 8) + '" height="' + (2 * S + 4) + '" rx="26" fill="#6e4726"' +
        (path.has(idx) && p.last.path[p.last.path.length - 1] === idx ? ' stroke="#ffd75e" stroke-width="3"' : '') + '/>'
      out += seeds(x + (SW - 8) / 2, y + S + 2, p.stores[seat], 20)
      out += '<text x="' + (x + (SW - 8) / 2) + '" y="' + (y + 2 * S + 22) + '" text-anchor="middle" font-size="16" font-weight="bold" fill="#fff3dc">' + p.stores[seat] + '</text>'
    }
    store(top, M + 4)                                   // the top player's store: left end
    store(bottom, W - M - SW + 4)                       // yours (or South's): right end, where your row runs to
    for (let c = 0; c < 6; c++) {
      const x = M + SW + S * c + S / 2
      for (const [seat, pit, y] of [[top, 6 - c, M + S / 2 + 6], [bottom, c + 1, M + S * 1.5 + 10]]) {
        const idx = seat * 7 + pit - 1
        const n = p.pits[seat][pit - 1]
        const last = p.last && p.last.path[p.last.path.length - 1] === idx
        const picked = seat === bottom && MANCALA_PICK.pit === pit
        out += '<ellipse cx="' + x + '" cy="' + y + '" rx="29" ry="27" fill="' + (path.has(idx) ? '#7d5531' : '#6e4726') + '"' +
          (picked ? ' stroke="#5fd3ff" stroke-width="4"' : last ? ' stroke="#ffd75e" stroke-width="3"' : '') + '/>'
        out += seeds(x, y, n, 17)
        out += '<text x="' + x + '" y="' + (seat === top ? y - 31 : y + 43) + '" text-anchor="middle" font-size="13" fill="#fff3dc">' +
          (n > 18 ? n + ' seeds' : n) + '</text>'
        if (seat === bottom && mine.includes(pit)) out += '<ellipse data-p="' + pit + '" cx="' + x + '" cy="' + y + '" rx="31" ry="29" fill="transparent"/>'
      }
    }
    return out + '</svg>'
  }

  function renderMancala (ctx) {
    const { view, root } = ctx
    const p = view.position
    const bottom = view.my_seat === null ? 0 : view.my_seat
    const key = view.id + ':' + p.ply
    if (MANCALA_PICK.key !== key) { MANCALA_PICK.key = key; MANCALA_PICK.pit = null }
    const mine = view.your_turn ? p.explain.map(t => Number(t.split(':')[0].replace('pit ', ''))) : []
    const draw = () => {
      root.replaceChildren()
      const label = s => nameOf(view, s) + (s === bottom ? (view.my_seat === null ? ' (bottom row, store on the right)' : ' (you: bottom row, store on the right)') : ' (top row, store on the left)')
      root.append(el('p', { class: 'hint mancala-info', text: label(1 - bottom) + ' \u00b7 ' + label(bottom) }))
      const board = svgNode(mancalaBoard(p, bottom, mine))
      board.addEventListener('click', (ev) => {
        const t = ev.target.closest('[data-p]')
        if (!t) return
        MANCALA_PICK.pit = Number(t.dataset.p)
        draw()
      })
      root.append(el('div', { class: 'go-wrap' }, board))
      if (p.result) { root.append(el('p', { class: 'hint', text: p.result })); return }
      root.append(el('p', { class: 'ur-roll', text: nameOf(view, p.turn) + ' to move' }))
      if (!view.your_turn) return
      const chosen = MANCALA_PICK.pit && p.explain.find(t => t.startsWith('pit ' + MANCALA_PICK.pit + ':'))
      if (chosen) {
        root.append(el('div', { class: 'ur-moves' }, el('button', { type: 'button', class: 'primary', text: 'Sow ' + chosen, onclick: () => ctx.move('pit ' + MANCALA_PICK.pit) })))
      } else {
        root.append(el('p', { class: 'hint', text: 'Tap one of your pits (bottom row) to see where its seeds would end, then sow it.' }))
      }
      root.append(el('ul', { class: 'mancala-explain' }, p.explain.map(t => el('li', { text: t }))))
    }
    draw()
  }

  // ------------------------------------------------------------------ Backgammon

  const BG_PICK = { key: '', from: null, to: null }   // tap a point, then where it goes: a tap is never a move by itself

  function bgBoard (p, legal) {
    const PW = 40; const M = 12; const BARW = 34; const TRAY = 46; const H = 2 * 210 + 24
    const W = M * 2 + PW * 12 + BARW + TRAY
    const mineFill = p.me === 0 ? '#fbfbf7' : '#2b2b2b'; const theirFill = p.me === 0 ? '#2b2b2b' : '#fbfbf7'
    const froms = new Set(legal.map(m => m.split('/')[0]))
    const tos = new Set(BG_PICK.from ? legal.filter(m => m.startsWith(BG_PICK.from + '/')).map(m => m.split('/')[1]) : [])
    const lastTo = new Set(p.last && p.last.seat === p.me ? [] : (p.last ? p.last.moves.map(m => m.replace('*', '').split('/')[1]) : []))
    let out = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" class="bg-board" role="img" aria-label="The backgammon board, from your side">' +
      '<rect width="100%" height="100%" rx="10" fill="#5c3d22"/>' +
      '<rect x="' + M + '" y="' + M + '" width="' + (PW * 12 + BARW) + '" height="' + (H - 2 * M) + '" fill="#2f6b4f"/>'
    // where point n (1-24, your numbering) sits: 13-24 along the top left to right, 12-1 along the bottom left to right
    const colOf = n => n >= 13 ? n - 13 : 12 - n
    const xOf = n => { const c = colOf(n); return M + PW * c + (c >= 6 ? BARW : 0) }
    const checker = (cx, cy, fill, ring) => '<circle cx="' + cx + '" cy="' + cy + '" r="17" fill="' + fill + '" stroke="' + (ring || '#555') + '" stroke-width="' + (ring ? 3 : 1.5) + '"/>'
    for (let n = 1; n <= 24; n++) {
      const x = xOf(n); const top = n >= 13
      const y0 = top ? M : H - M; const tip = top ? M + 175 : H - M - 175
      const fill = (colOf(n) % 2) ? '#e8d6ad' : '#b35a3c'
      out += '<polygon points="' + x + ',' + y0 + ' ' + (x + PW) + ',' + y0 + ' ' + (x + PW / 2) + ',' + tip + '" fill="' + fill + '"' +
        (String(n) === BG_PICK.from ? ' stroke="#5fd3ff" stroke-width="4"' : '') + '/>'
      out += '<text x="' + (x + PW / 2) + '" y="' + (top ? y0 + 205 : y0 - 192) + '" text-anchor="middle" font-size="12" fill="#f4ecd8">' + n + '</text>'
      const count = p.mine[n - 1] || p.theirs[n - 1]
      const fillC = p.mine[n - 1] ? mineFill : theirFill
      for (let k = 0; k < Math.min(count, 5); k++) {
        const cy = top ? M + 19 + k * 34 : H - M - 19 - k * 34
        out += checker(x + PW / 2, cy, fillC, k === Math.min(count, 5) - 1 && lastTo.has(String(n)) ? '#d35400' : null)
      }
      if (count > 5) out += '<text x="' + (x + PW / 2) + '" y="' + (top ? M + 19 + 4 * 34 + 5 : H - M - 19 - 4 * 34 + 5) + '" text-anchor="middle" font-size="15" font-weight="bold" fill="' + (fillC === '#2b2b2b' ? '#fff' : '#222') + '">' + count + '</text>'
      if (tos.has(String(n))) out += '<circle cx="' + (x + PW / 2) + '" cy="' + (top ? tip - 14 : tip + 14) + '" r="' + (BG_PICK.to === String(n) ? 11 : 7) + '" fill="#5fd3ff" fill-opacity=".85"/>'
      if (froms.has(String(n)) || tos.has(String(n))) out += '<rect data-p="' + n + '" x="' + x + '" y="' + (top ? M : H / 2) + '" width="' + PW + '" height="' + (H / 2 - M) + '" fill="transparent"/>'
    }
    // the bar: your checkers on the bottom half, theirs on the top
    const bx = M + PW * 6
    out += '<rect x="' + bx + '" y="' + M + '" width="' + BARW + '" height="' + (H - 2 * M) + '" fill="#4a3019"' + (BG_PICK.from === 'bar' ? ' stroke="#5fd3ff" stroke-width="4"' : '') + '/>'
    for (let k = 0; k < Math.min(p.bar[1], 4); k++) out += checker(bx + BARW / 2, M + 60 + k * 36, theirFill)
    for (let k = 0; k < Math.min(p.bar[0], 4); k++) out += checker(bx + BARW / 2, H - M - 60 - k * 36, mineFill)
    if (p.bar[0] > 4 || p.bar[1] > 4) out += '<text x="' + (bx + BARW / 2) + '" y="' + (H / 2 + 5) + '" text-anchor="middle" font-size="13" fill="#f4ecd8">' + p.bar[1] + ' / ' + p.bar[0] + '</text>'
    if (froms.has('bar')) out += '<rect data-p="bar" x="' + bx + '" y="' + (H / 2) + '" width="' + BARW + '" height="' + (H / 2 - M) + '" fill="transparent"/>'
    // the tray: borne off (yours at the bottom, by your home board)
    const tx = M + PW * 12 + BARW + 6
    out += '<rect x="' + tx + '" y="' + M + '" width="' + (TRAY - 10) + '" height="' + (H - 2 * M) + '" rx="6" fill="#3d2814"' + (tos.has('off') ? ' stroke="#5fd3ff" stroke-width="3"' : '') + '/>'
    out += '<text x="' + (tx + (TRAY - 10) / 2) + '" y="' + (M + 30) + '" text-anchor="middle" font-size="15" fill="#f4ecd8">' + p.off[1] + '</text>'
    out += '<text x="' + (tx + (TRAY - 10) / 2) + '" y="' + (H - M - 18) + '" text-anchor="middle" font-size="15" font-weight="bold" fill="#f4ecd8">' + p.off[0] + '</text>'
    out += '<text x="' + (tx + (TRAY - 10) / 2) + '" y="' + (H / 2 + 4) + '" text-anchor="middle" font-size="11" fill="#c9b48a">off</text>'
    if (tos.has('off')) out += '<rect data-p="off" x="' + tx + '" y="' + M + '" width="' + (TRAY - 10) + '" height="' + (H - 2 * M) + '" fill="transparent"/>'
    return out + '</svg>'
  }

  function renderBackgammon (ctx) {
    const { view, root } = ctx
    const p = view.position
    const key = view.id + ':' + p.ply + ':' + p.dice.join('')
    if (BG_PICK.key !== key) { BG_PICK.key = key; BG_PICK.from = null; BG_PICK.to = null }
    const legal = view.your_turn ? p.legal : []
    const draw = () => {
      root.replaceChildren()
      const you = view.my_seat === null ? nameOf(view, 0) : 'you'
      root.append(el('p', { class: 'hint bg-info', text: 'Points numbered from ' + (view.my_seat === null ? nameOf(view, 0) + '\'s' : 'your') + ' side: ' +
        you + ' move down toward 1, then off (bottom right). Pips to go: ' + p.pips[0] + ' for ' + nameOf(view, p.me) + ', ' + p.pips[1] + ' for ' + nameOf(view, 1 - p.me) + '.' }))
      const board = svgNode(bgBoard(p, legal))
      board.addEventListener('click', (ev) => {
        const t = ev.target.closest('[data-p]')
        if (!t) return
        const pt = t.dataset.p
        if (BG_PICK.from && legal.includes(BG_PICK.from + '/' + pt)) BG_PICK.to = pt
        else if (legal.some(m => m.startsWith(pt + '/'))) { BG_PICK.from = pt; BG_PICK.to = null }
        draw()
      })
      root.append(el('div', { class: 'go-wrap' }, board))
      if (p.result) { root.append(el('p', { class: 'hint', text: p.result })); return }
      root.append(el('div', { class: 'bg-dice', 'aria-label': 'Dice to play' },
        el('span', { class: 'bg-who', text: nameOf(view, p.turn) + ' to play' }),
        p.dice.map(d => el('span', { class: 'bg-die', text: String(d) }))))
      if (!view.your_turn) return
      if (BG_PICK.from && BG_PICK.to) {
        const move = BG_PICK.from + '/' + BG_PICK.to
        root.append(el('div', { class: 'ur-moves' }, el('button', { type: 'button', class: 'primary', text: 'Move ' + move, onclick: () => ctx.move(move) })))
      } else {
        root.append(el('p', { class: 'hint', text: BG_PICK.from ? 'Now tap where it goes (the blue marks).' : 'Tap a point with a checker you can move, then where it goes.' }))
      }
      root.append(el('div', { class: 'bg-legal', role: 'group', 'aria-label': 'Your moves' },
        legal.map(m => el('button', { type: 'button', class: 'quiet', text: m, onclick: () => ctx.move(m) }))))
    }
    draw()
  }

  // ------------------------------------------------------------------ Chess

  const CHESS_PICK = { key: '', from: null, to: null }   // tap a piece, then a square: a tap is never a move by itself
  // The pieces as simple drawn shapes, in a 45 x 45 box, the same on every computer (12-23: chess symbols from fonts
  // came out half filled and half not on Windows, and an emoji pawn). Light pieces have dark edges; dark pieces light.
  const PIECE_SHAPES = {
    p: '<circle cx="22.5" cy="14" r="6"/><path d="M16 31 L19 20 L26 20 L29 31 Z"/><rect x="12" y="31" width="21" height="6" rx="2"/>',
    r: '<rect x="12" y="32" width="21" height="6" rx="2"/><rect x="15.5" y="17" width="14" height="15"/>' +
       '<path d="M13 17 L13 9 L18 9 L18 12 L20.5 12 L20.5 9 L24.5 9 L24.5 12 L27 12 L27 9 L32 9 L32 17 Z"/>',
    n: '<path d="M13 37 L32 37 L32 31 L29 23 L31 14 L26 8 L20 9 L13 15 L11 22 L16 23 L20 19.5 L20.5 24 L14 31 Z"/>' +
       '<circle cx="23.5" cy="13.5" r="1.6" class="eye"/>',
    b: '<rect x="12" y="32" width="21" height="6" rx="2"/><path d="M16 32 Q22.5 28 29 32 Z"/>' +
       '<ellipse cx="22.5" cy="20" rx="7.5" ry="10"/><circle cx="22.5" cy="7.5" r="3"/><path d="M20 16 L25 21" class="slit"/>',
    q: '<rect x="12" y="32" width="21" height="6" rx="2"/><path d="M14 32 L31 32 L29 19 L16 19 Z"/>' +
       '<path d="M12 19 L15 7 L18.5 15 L22.5 5 L26.5 15 L30 7 L33 19 Z"/>' +
       '<circle cx="15" cy="7" r="2"/><circle cx="22.5" cy="5" r="2"/><circle cx="30" cy="7" r="2"/>',
    k: '<rect x="12" y="32" width="21" height="6" rx="2"/><path d="M14 32 L31 32 L29 18 L16 18 Z"/>' +
       '<rect x="13" y="14" width="19" height="5" rx="2"/><rect x="21" y="2" width="3" height="12"/><rect x="17.5" y="5" width="10" height="3"/>'
  }
  function pieceSvg (pc, x, y, S) {
    const light = pc === pc.toUpperCase()
    const fill = light ? '#fbfbf7' : '#2b2b2b'; const edge = light ? '#2b2b2b' : '#d8cdb8'
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + (S / 45) + ')" fill="' + fill + '" stroke="' + edge +
      '" stroke-width="1.6" stroke-linejoin="round">' + PIECE_SHAPES[pc.toLowerCase()].replace('class="eye"', 'fill="' + edge + '" stroke="none"')
      .replace('class="slit"', 'fill="none"') + '</g>'
  }
  const CFILES = 'abcdefgh'

  function chessBoard (p, legal) {
    const S = 52; const M = 22
    const W = M * 2 + S * 8
    const sqName = i => CFILES[i % 8] + (Math.floor(i / 8) + 1)
    const pos = i => { const f = i % 8; const r = Math.floor(i / 8); return p.flip ? [M + S * (7 - f), M + S * r] : [M + S * f, M + S * (7 - r)] }
    const froms = new Set(legal.map(m => m.from))
    const tos = new Set(CHESS_PICK.from ? legal.filter(m => m.from === CHESS_PICK.from).map(m => m.to) : [])
    const kingInCheck = p.check ? p.board.indexOf(p.turn === 0 ? 'K' : 'k') : -1
    let out = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + W + '" class="chess-board" role="img" aria-label="The chess board, from your side">' +
      '<rect width="100%" height="100%" rx="8" fill="#5c3d22"/>'
    for (let i = 0; i < 64; i++) {
      const [x, y] = pos(i)
      const name = sqName(i)
      const light = (i % 8 + Math.floor(i / 8)) % 2 === 1
      const last = p.last && (p.last.from === name || p.last.to === name)
      out += '<rect x="' + x + '" y="' + y + '" width="' + S + '" height="' + S + '" fill="' + (i === kingInCheck ? '#e57373' : last ? (light ? '#f2e394' : '#c9b458') : light ? '#f0d9b5' : '#b58863') + '"/>'
      if (name === CHESS_PICK.from) out += '<rect x="' + (x + 2) + '" y="' + (y + 2) + '" width="' + (S - 4) + '" height="' + (S - 4) + '" fill="none" stroke="#1f5f7a" stroke-width="4"/>'
      const pc = p.board[i]
      if (pc !== '.') out += pieceSvg(pc, x, y, S)
      if (tos.has(name)) out += '<circle cx="' + (x + S / 2) + '" cy="' + (y + S / 2) + '" r="' + (name === CHESS_PICK.to ? 13 : 8) + '" fill="#1f5f7a" fill-opacity="' + (name === CHESS_PICK.to ? '.85' : '.5') + '"/>'
      if (froms.has(name) || tos.has(name)) out += '<rect data-sq="' + name + '" x="' + x + '" y="' + y + '" width="' + S + '" height="' + S + '" fill="transparent"/>'
    }
    for (let k = 0; k < 8; k++) {
      const f = p.flip ? 7 - k : k; const r = p.flip ? k + 1 : 8 - k
      out += '<text x="' + (M + S * k + S / 2) + '" y="' + (W - 6) + '" text-anchor="middle" font-size="13" fill="#f4ecd8">' + CFILES[f] + '</text>'
      out += '<text x="' + (M / 2) + '" y="' + (M + S * k + S / 2 + 5) + '" text-anchor="middle" font-size="13" fill="#f4ecd8">' + r + '</text>'
    }
    return out + '</svg>'
  }

  function renderChess (ctx) {
    const { view, root } = ctx
    const p = view.position
    const key = view.id + ':' + p.ply
    if (CHESS_PICK.key !== key) { CHESS_PICK.key = key; CHESS_PICK.from = null; CHESS_PICK.to = null }
    const legal = view.your_turn ? p.legal : []
    const draw = () => {
      root.replaceChildren()
      const board = svgNode(chessBoard(p, legal))
      board.addEventListener('click', (ev) => {
        const t = ev.target.closest('[data-sq]')
        if (!t) return
        const sqn = t.dataset.sq
        if (CHESS_PICK.from && legal.some(m => m.from === CHESS_PICK.from && m.to === sqn)) CHESS_PICK.to = sqn
        else if (legal.some(m => m.from === sqn)) { CHESS_PICK.from = sqn; CHESS_PICK.to = null }
        draw()
      })
      root.append(el('div', { class: 'go-wrap' }, board))
      if (p.result) { root.append(el('p', { class: 'hint', text: p.result })) } else {
        root.append(el('p', { class: 'ur-roll', text: nameOf(view, p.turn) + ' to move' + (p.check ? ' (in check)' : '') }))
      }
      if (view.your_turn && !p.result) {
        const choices = CHESS_PICK.from && CHESS_PICK.to ? legal.filter(m => m.from === CHESS_PICK.from && m.to === CHESS_PICK.to) : []
        if (choices.length) {
          root.append(el('div', { class: 'ur-moves' }, choices.map(m => el('button', {
            type: 'button', class: 'primary',
            text: choices.length > 1 ? 'Promote to a ' + ({ Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' })[m.promo] + ' (' + m.san + ')' : 'Play ' + m.san,
            onclick: () => ctx.move(m.san)
          }))))
        } else {
          root.append(el('p', { class: 'hint', text: CHESS_PICK.from ? 'Now tap the square it goes to.' : 'Tap one of your pieces, then where it goes.' }))
        }
      }
      if (p.moves.length) {
        const start = Math.max(0, p.moves.length - 16)
        const parts = []
        for (let i = start; i < p.moves.length; i++) parts.push((i % 2 === 0 ? (Math.floor(i / 2) + 1) + '. ' : (i === start ? (Math.floor(i / 2) + 1) + '... ' : '')) + p.moves[i])
        root.append(el('p', { class: 'hint chess-moves', text: 'Moves: ' + parts.join(' ') }))
      }
    }
    draw()
  }

  // ------------------------------------------------------------------ Hnefatafl

  const TAFL_PICK = { key: '', from: null, to: null }    // tap a piece, then a square: a tap is never a move by itself

  function taflBoard (p, legal) {
    const S = 44; const M = 26
    const n = p.size
    const name = i => p.cols[i % n] + (Math.floor(i / n) + 1)
    const xy = i => [M + S * (i % n), M + S * (n - 1 - Math.floor(i / n))]
    const W = M + S * n + 6
    const starts = new Set(legal.map(m => m.split('-')[0]))
    const ends = new Set(TAFL_PICK.from ? legal.filter(m => m.startsWith(TAFL_PICK.from + '-')).map(m => m.split('-')[1]) : [])
    let out = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + W + '" class="tafl-board" role="img" aria-label="The Hnefatafl board">' +
      '<rect width="100%" height="100%" rx="8" fill="#d9c49a"/>'
    for (let c = 0; c < n; c++) out += '<text x="' + (M + S * c + S / 2) + '" y="18" text-anchor="middle" font-size="14" fill="#3d2b1d">' + p.cols[c] + '</text>'
    for (let i = 0; i < n * n; i++) {
      const [x, y] = xy(i)
      const sq = name(i)
      if (i % n === 0) out += '<text x="12" y="' + (y + S / 2 + 5) + '" text-anchor="middle" font-size="13" fill="#3d2b1d">' + (Math.floor(i / n) + 1) + '</text>'
      const special = p.corners.includes(sq) || sq === p.throne
      const lastHere = p.last && (p.last[0] === sq || p.last[1] === sq)
      out += '<rect x="' + (x + 1) + '" y="' + (y + 1) + '" width="' + (S - 2) + '" height="' + (S - 2) + '" fill="' + (special ? '#b08850' : '#efe2c4') + '"' +
        (lastHere ? ' stroke="#d35400" stroke-width="3"' : ' stroke="#b8a06e"') + '/>'
      const piece = p.board[i]
      if (piece === 'a') out += '<circle cx="' + (x + S / 2) + '" cy="' + (y + S / 2) + '" r="15" fill="#2b2b2b"/>'
      if (piece === 'd') out += '<circle cx="' + (x + S / 2) + '" cy="' + (y + S / 2) + '" r="15" fill="#fbfbf7" stroke="#2b2b2b" stroke-width="2"/>'
      if (piece === 'k') out += '<circle cx="' + (x + S / 2) + '" cy="' + (y + S / 2) + '" r="17" fill="#e9c46a" stroke="#2b2b2b" stroke-width="2.5"/>' +
        '<text x="' + (x + S / 2) + '" y="' + (y + S / 2 + 6) + '" text-anchor="middle" font-size="17" font-weight="bold" fill="#2b2b2b">K</text>'
      if (sq === TAFL_PICK.from) out += '<rect x="' + (x + 3) + '" y="' + (y + 3) + '" width="' + (S - 6) + '" height="' + (S - 6) + '" fill="none" stroke="#1f5f7a" stroke-width="4"/>'
      if (ends.has(sq)) out += '<circle cx="' + (x + S / 2) + '" cy="' + (y + S / 2) + '" r="' + (sq === TAFL_PICK.to ? 11 : 6) + '" fill="#1f5f7a" fill-opacity="' + (sq === TAFL_PICK.to ? '.9' : '.5') + '"/>'
      if (starts.has(sq) || ends.has(sq)) out += '<rect data-t="' + sq + '" x="' + x + '" y="' + y + '" width="' + S + '" height="' + S + '" fill="transparent"/>'
    }
    return out + '</svg>'
  }

  function renderHnefatafl (ctx) {
    const { view, root } = ctx
    const p = view.position
    const key = view.id + ':' + p.ply
    if (TAFL_PICK.key !== key) { TAFL_PICK.key = key; TAFL_PICK.from = null; TAFL_PICK.to = null }
    const legal = view.your_turn ? view.legal : []
    const draw = () => {
      root.replaceChildren()
      const board = svgNode(taflBoard(p, legal))
      board.addEventListener('click', (ev) => {
        const t = ev.target.closest('[data-t]')
        if (!t) return
        const sq = t.dataset.t
        if (TAFL_PICK.from && legal.includes(TAFL_PICK.from + '-' + sq)) TAFL_PICK.to = sq
        else if (legal.some(m => m.startsWith(sq + '-'))) { TAFL_PICK.from = sq; TAFL_PICK.to = null }
        draw()
      })
      root.append(el('p', { class: 'hint tafl-info', text: 'Black: Attackers (move first). White: Defenders. Gold K: the King. Dark squares: the throne and the corners.' +
        ' Captured: ' + p.captured[0] + ' Defenders, ' + p.captured[1] + ' Attackers' + (p.last ? ' \u00b7 last move ' + p.last.join('-') : '') }),
      el('div', { class: 'go-wrap' }, board))
      if (p.result) root.append(el('p', { class: 'hint tafl-info', text: p.result }))
      if (!view.your_turn) return
      const move = TAFL_PICK.from && TAFL_PICK.to ? TAFL_PICK.from + '-' + TAFL_PICK.to : null
      const box = el('input', { type: 'text', maxlength: '9', autocomplete: 'off', 'aria-label': 'Or type a move', placeholder: 'e1-e4' })
      root.append(el('div', { class: 'row go-actions' },
        el('button', { type: 'button', class: 'primary', disabled: !move, text: move ? 'Move ' + move : (TAFL_PICK.from ? 'Tap where it goes' : 'Tap one of your pieces'), onclick: () => ctx.move(move) }),
        el('form', { class: 'row', onsubmit: (ev) => { ev.preventDefault(); const t = box.value.trim(); if (t) ctx.move(t) } }, box, el('button', { type: 'submit', text: 'Play typed move' }))))
    }
    draw()
  }

  // ------------------------------------------------------------------ Spades (partners)

  function renderSpades (ctx) {
    const { view, root } = ctx
    const p = view.position
    const mine = view.my_seat
    const C = window.BeachCards
    root.replaceChildren()
    const bidText = b => b === null ? 'not yet' : (b === 0 ? 'nil' : String(b))
    const teamLine = t => el('span', { class: 'spades-team' }, nameOf(view, t) + ' & ' + nameOf(view, t + 2) + ': ' + p.scores[t] + ' (' + p.bags[t] + ' bags)')
    root.append(el('p', { class: 'hint spades-scores' }, teamLine(0), teamLine(1), el('span', { text: 'game to ' + p.target })))
    root.append(el('div', { class: 'opponents' }, others(view).map(s => el('div', { class: 'opp' + (s === p.partner ? ' partner' : '') },
      seatHead(view, s, el('span', { class: 'count', text: p.counts[s] + ' cards' })),
      el('span', { class: 'hint', text: (s === p.partner ? 'your partner \u00b7 ' : '') + 'bid ' + bidText(p.bids[s]) + (p.phase === 'play' ? ' \u00b7 took ' + p.won[s] : '') + (s === p.dealer ? ' \u00b7 dealer' : '') })))))
    const trick = el('div', { class: 'trick' }, p.trick.length
      ? p.trick.map(([s, c]) => el('div', { class: 'trick-card' }, C.cardNode(c), el('span', { class: 'hint', text: nameOf(view, s) })))
      : el('p', { class: 'hint', text: p.phase === 'bid' ? 'Bidding: how many tricks will you take?' : (view.status === 'playing' ? nameOf(view, view.to_move) + ' leads.' : '') }))
    root.append(el('div', { class: 'middle' }, trick, el('p', { class: 'hint', text: 'Spades are trumps' + (p.broken ? ' \u00b7 spades broken' : '') })))
    if (p.result) root.append(el('p', { class: 'hint', text: p.result }))
    if (mine === null || mine === undefined) {
      root.append(el('p', { class: 'hint watching-note', text: 'You\'re watching: everyone\'s hands stay hidden.' }))
      return
    }
    root.append(el('div', { class: 'me-row' + (view.your_turn ? ' to-move' : '') },
      el('strong', { text: 'You' }), el('span', { class: 'hint', text: 'bid ' + bidText(p.bids[mine]) + (p.phase === 'play' ? ' \u00b7 took ' + p.won[mine] : '') })))
    const hand = p.hand || []
    const playable = new Set(view.your_turn && p.phase === 'play' ? view.legal.map(m => m.slice(5)) : [])
    root.append(el('div', { class: 'hand-flat', role: 'group', 'aria-label': 'Your hand' }, hand.map(code => {
      const live = playable.has(code)
      return el(live ? 'button' : 'span', {
        class: 'in-hand' + (live ? ' playable' : '') + (view.your_turn && p.phase === 'play' && !live ? ' dim' : ''),
        type: live ? 'button' : null,
        'aria-label': C.cardLabel(code) + (live ? ': play it' : ''),
        onclick: live ? () => ctx.move('play ' + code) : null
      }, C.cardNode(code))
    })))
    if (view.your_turn && p.phase === 'bid') {
      const choices = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]
      root.append(el('div', { class: 'spades-bids', role: 'group', 'aria-label': 'Your bid' },
        el('span', { class: 'hint', text: 'Your bid (your partner bid ' + bidText(p.bids[p.partner]) + '):' }),
        choices.map(n => el('button', { type: 'button', class: n === 0 ? 'quiet' : 'primary', text: n === 0 ? 'Nil' : String(n), onclick: () => ctx.move(n === 0 ? 'bid nil' : 'bid ' + n) }))))
    }
  }

  // ------------------------------------------------------------------ Hearts

  function renderHearts (ctx) {
    const { view, root } = ctx
    const p = view.position
    const mine = view.my_seat
    const C = window.BeachCards
    root.replaceChildren()
    root.append(el('div', { class: 'opponents' }, others(view).map(s => el('div', { class: 'opp' },
      seatHead(view, s, el('span', { class: 'count', text: p.counts[s] + ' cards' })),
      el('span', { class: 'hint', text: 'score ' + p.scores[s] + ' · this hand ' + p.points[s] }),
      p.phase === 'pass' && p.chosen.includes(s) ? el('span', { class: 'hint', text: 'has chosen a pass' }) : null))))
    // The trick in the middle.
    const trick = el('div', { class: 'trick' }, p.trick.length
      ? p.trick.map(([s, c]) => el('div', { class: 'trick-card' }, C.cardNode(c), el('span', { class: 'hint', text: nameOf(view, s) })))
      : el('p', { class: 'hint', text: p.phase === 'pass' ? 'Passing ' + p.direction + ': everyone chooses three cards.' : (view.status === 'playing' ? nameOf(view, view.to_move) + ' leads.' : '') }))
    root.append(el('div', { class: 'middle' }, trick,
      el('p', { class: 'hint', text: 'Game to ' + p.target + ', lowest wins' + (p.broken ? ' · hearts broken' : '') })))
    if (mine === null) {
      root.append(el('p', { class: 'hint watching-note', text: 'You\'re watching: everyone\'s hands stay hidden.' }))
      return
    }
    root.append(el('div', { class: 'me-row' + (view.your_turn ? ' to-move' : '') },
      el('strong', { text: 'You' }), el('span', { class: 'hint', text: 'score ' + p.scores[mine] + ' · this hand ' + p.points[mine] })))
    const key = view.id + ':' + p.ply
    const passing = view.your_turn && p.phase === 'pass'
    const chosen = passing ? (picks[key] = picks[key] || []) : []
    const hand = p.hand || []
    const playable = new Set(view.your_turn && p.phase === 'play' ? view.legal.map(m => m.slice(5)) : [])
    const box = el('div', { class: 'hand-flat', role: 'group', 'aria-label': 'Your hand' }, hand.map(code => {
      const live = passing || playable.has(code)
      const isChosen = chosen.includes(code) || (p.passing || []).includes(code)
      return el(live ? 'button' : 'span', {
        class: 'in-hand' + (live ? ' playable' : '') + (view.your_turn && !live ? ' dim' : '') + (isChosen ? ' chosen' : ''),
        type: live ? 'button' : null,
        'aria-label': C.cardLabel(code) + (passing ? (isChosen ? ': chosen to pass' : ': choose to pass') : live ? ': play it' : ''),
        onclick: live ? () => {
          if (passing) {
            const i = chosen.indexOf(code)
            if (i >= 0) chosen.splice(i, 1)
            else if (chosen.length < 3) chosen.push(code)
            renderHearts(ctx)
          } else ctx.move('play ' + code)
        } : null
      }, C.cardNode(code))
    }))
    root.append(box)
    if (passing) {
      root.append(el('div', { class: 'hand-actions' },
        el('button', { type: 'button', class: 'primary', disabled: chosen.length !== 3,
          text: chosen.length === 3 ? 'Pass these three ' + (p.direction === 'across' ? 'across' : 'to the ' + p.direction) : 'Choose ' + (3 - chosen.length) + ' more',
          onclick: () => ctx.move('pass ' + chosen.join(' ')) })))
    }
  }

  // ------------------------------------------------------------------ shared

  // ------------------------------------------------------------------ Reversi

  const REVERSI_PICK = { key: '', sq: null }    // tap a square, then play it: a tap is never a move by itself
  const REVERSI_FILES = 'abcdefgh'

  function reversiBoard (p, legal) {
    const S = 48; const M = 26
    const W = M + S * 8 + 8
    const name = i => REVERSI_FILES[i % 8] + (Math.floor(i / 8) + 1)
    const xy = i => [M + S * (i % 8), M + S * (7 - Math.floor(i / 8))]   // a1 at the bottom left
    const flipped = new Set(p.flipped || [])
    let out = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + W + '" class="reversi-board" role="img" aria-label="The Reversi board">' +
      '<rect width="100%" height="100%" rx="8" fill="#5c3d22"/>' +
      '<rect x="' + M + '" y="' + M + '" width="' + (S * 8) + '" height="' + (S * 8) + '" fill="#2f7a4f"/>'
    for (let c = 0; c < 8; c++) {
      out += '<text x="' + (M + S * c + S / 2) + '" y="18" text-anchor="middle" font-size="14" fill="#fff3dc">' + REVERSI_FILES[c] + '</text>'
      out += '<text x="13" y="' + (M + S * (7 - c) + S / 2 + 5) + '" text-anchor="middle" font-size="14" fill="#fff3dc">' + (c + 1) + '</text>'
    }
    for (let i = 0; i < 64; i++) {
      const [x, y] = xy(i)
      const sq = name(i)
      const cx = x + S / 2; const cy = y + S / 2
      out += '<rect x="' + x + '" y="' + y + '" width="' + S + '" height="' + S + '" fill="none" stroke="#1d4f33" stroke-width="1.5"/>'
      if (sq === p.last) out += '<rect x="' + (x + 2) + '" y="' + (y + 2) + '" width="' + (S - 4) + '" height="' + (S - 4) + '" fill="#3f9563"/>'
      const d = p.board[i]
      if (d === 'B' || d === 'W') {
        out += '<circle cx="' + cx + '" cy="' + cy + '" r="18" fill="' + (d === 'B' ? '#222' : '#f7f5ee') + '" stroke="#111" stroke-width="1.5"/>'
        if (flipped.has(sq)) out += '<circle cx="' + cx + '" cy="' + cy + '" r="6" fill="none" stroke="#e8a92a" stroke-width="2.5"/>'   // flipped last move
        if (sq === p.last) out += '<circle cx="' + cx + '" cy="' + cy + '" r="4" fill="#d35400"/>'                                       // the disc just placed
      }
      if (legal.has(sq)) {
        const picked = sq === REVERSI_PICK.sq
        out += picked
          ? '<circle cx="' + cx + '" cy="' + cy + '" r="18" fill="' + (p.turn === 0 ? '#222' : '#f7f5ee') + '" fill-opacity=".55" stroke="#5fd3ff" stroke-width="3"/>'
          : '<circle cx="' + cx + '" cy="' + cy + '" r="6" fill="#fff3dc" fill-opacity=".7"/>'
        out += '<rect data-r="' + sq + '" x="' + x + '" y="' + y + '" width="' + S + '" height="' + S + '" fill="transparent"/>'
      }
    }
    return out + '</svg>'
  }

  function renderReversi (ctx) {
    const { view, root } = ctx
    const p = view.position
    const key = view.id + ':' + p.ply
    if (REVERSI_PICK.key !== key) { REVERSI_PICK.key = key; REVERSI_PICK.sq = null }
    const explain = view.your_turn ? (p.explain || []) : []
    const legal = new Set(explain.map(t => t.split(' ')[0]))
    const draw = () => {
      root.replaceChildren()
      const board = svgNode(reversiBoard(p, legal))
      board.addEventListener('click', (ev) => {
        const t = ev.target.closest('[data-r]')
        if (!t || !legal.has(t.dataset.r)) return
        REVERSI_PICK.sq = t.dataset.r
        draw()
      })
      const discs = n => n + (n === 1 ? ' disc' : ' discs')
      const counts = 'Black (' + nameOf(view, 0) + '): ' + discs(p.counts[0]) + ' \u00b7 White (' + nameOf(view, 1) + '): ' + discs(p.counts[1])
      const last = p.last ? ' \u00b7 last move ' + p.last + (p.flipped.length ? ', flipped ' + p.flipped.join(', ') : '') : ''
      root.append(el('p', { class: 'hint reversi-info', text: counts + last }), el('div', { class: 'go-wrap' }, board))
      if (p.result) { root.append(el('p', { class: 'hint reversi-info', text: p.result })); return }
      if (p.passed !== null && p.passed !== undefined) root.append(el('p', { class: 'hint', text: nameOf(view, p.passed) + ' had no move and passed.' }))
      root.append(el('p', { class: 'ur-roll', text: nameOf(view, p.turn) + ' (' + (p.turn === 0 ? 'Black' : 'White') + ') to move' }))
      if (!view.your_turn) return
      if (p.legal && p.legal.length === 1 && p.legal[0] === 'pass') {
        root.append(el('div', { class: 'row go-actions' }, el('button', { type: 'button', class: 'primary', text: 'Pass (no move)', onclick: () => ctx.move('pass') })))
        return
      }
      const chosen = REVERSI_PICK.sq && explain.find(t => t.split(' ')[0] === REVERSI_PICK.sq)
      root.append(el('div', { class: 'row go-actions' },
        el('button', { type: 'button', class: 'primary', disabled: !chosen, text: chosen ? 'Play ' + chosen : 'Tap a dotted square', onclick: () => ctx.move(REVERSI_PICK.sq) })))
      root.append(el('p', { class: 'hint', text: 'Your moves: ' + explain.join(', ') }))
    }
    draw()
  }

  // ------------------------------------------------------------------ Nine men's morris

  const MORRIS_POINTS = ['a1', 'd1', 'g1', 'b2', 'd2', 'f2', 'c3', 'd3', 'e3', 'a4', 'b4', 'c4',
  'e4', 'f4', 'g4', 'c5', 'd5', 'e5', 'b6', 'd6', 'f6', 'a7', 'd7', 'g7']
  const MORRIS_PICK = { key: '', from: null, to: null }   // tap a man or a point, then confirm: a tap is never a move by itself
  const MORRIS_PHASE = { place: 'placing', move: 'moving', fly: 'flying: 3 men left, any empty point', remove: 'removing a man after a mill' }

  function morrisXY (name, S, M) { return [M + S * 'abcdefg'.indexOf(name[0]), M + S * (7 - Number(name[1]))] }

  function morrisChoices (legal) {
  const out = { place: new Set(), from: new Set(), remove: new Set() }
  for (const m of legal) {
    if (m.startsWith('remove ')) out.remove.add(m.slice(7))
    else if (m.includes('-')) out.from.add(m.split('-')[0])
    else out.place.add(m)
  }
  return out
  }

  function morrisBoard (p, legal) {
  const S = 56; const M = 34
  const W = M * 2 + S * 6
  const xy = n => morrisXY(n, S, M)
  const ch = morrisChoices(legal)
  const tos = new Set(MORRIS_PICK.from ? legal.filter(m => m.startsWith(MORRIS_PICK.from + '-')).map(m => m.split('-')[1]) : [])
  const last = p.last || {}
  let out = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + W + '" class="morris-board" role="img" aria-label="The nine men\'s morris board">' +
    '<rect width="100%" height="100%" rx="10" fill="#d9c49a"/>'
  for (const k of [0, 1, 2]) {                                     // the three nested squares
    const x = M + S * k; const w = S * (6 - 2 * k)
    out += '<rect x="' + x + '" y="' + x + '" width="' + w + '" height="' + w + '" fill="none" stroke="#5c3d22" stroke-width="4"/>'
  }
  for (const [a, b] of [['d1', 'd3'], ['d5', 'd7'], ['a4', 'c4'], ['e4', 'g4']]) {   // the lines joining their midpoints
    const [x1, y1] = xy(a); const [x2, y2] = xy(b)
    out += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#5c3d22" stroke-width="4"/>'
  }
  for (let c = 0; c < 7; c++) out += '<text x="' + (M + S * c) + '" y="' + (W - 8) + '" text-anchor="middle" font-size="14" fill="#3d2b1d">' + 'abcdefg'[c] + '</text>'
  for (let r = 1; r <= 7; r++) out += '<text x="12" y="' + (M + S * (7 - r) + 5) + '" text-anchor="middle" font-size="14" fill="#3d2b1d">' + r + '</text>'
  for (const n of MORRIS_POINTS) {
    const [x, y] = xy(n)
    const v = p.points[n]
    if (last.to === n) out += '<circle cx="' + x + '" cy="' + y + '" r="23" fill="none" stroke="#d35400" stroke-width="4"/>'
    if (last.from === n) out += '<circle cx="' + x + '" cy="' + y + '" r="14" fill="none" stroke="#d35400" stroke-width="2.5" stroke-dasharray="4 3"/>'
    if (v === 'W') out += '<circle cx="' + x + '" cy="' + y + '" r="17" fill="#fbfbf7" stroke="#2b2b2b" stroke-width="2"/>'
    else if (v === 'B') out += '<circle cx="' + x + '" cy="' + y + '" r="17" fill="#2b2b2b" stroke="#d8cdb8" stroke-width="2"/>'
    else out += '<circle cx="' + x + '" cy="' + y + '" r="6" fill="#5c3d22"/>'
    if (last.removed === n) {
      out += '<path d="M' + (x - 9) + ' ' + (y - 9) + 'L' + (x + 9) + ' ' + (y + 9) + 'M' + (x + 9) + ' ' + (y - 9) + 'L' + (x - 9) + ' ' + (y + 9) +
        '" stroke="#b3261e" stroke-width="3.5" stroke-linecap="round"/>'
    }
    if (ch.remove.has(n)) out += '<circle cx="' + x + '" cy="' + y + '" r="21" fill="none" stroke="#b3261e" stroke-width="2.5" stroke-dasharray="5 3"/>'
    if (n === MORRIS_PICK.from || (n === MORRIS_PICK.to && ch.remove.has(n))) {
      out += '<circle cx="' + x + '" cy="' + y + '" r="22" fill="none" stroke="#1f5f7a" stroke-width="4"/>'
    }
    if (tos.has(n) || ch.place.has(n)) {
      const on = n === MORRIS_PICK.to
      out += '<circle cx="' + x + '" cy="' + y + '" r="' + (on ? 12 : 7) + '" fill="#1f5f7a" fill-opacity="' + (on ? '.9' : '.5') + '"/>'
    }
    if (ch.place.has(n) || ch.from.has(n) || ch.remove.has(n) || tos.has(n)) {
      out += '<circle data-m="' + n + '" cx="' + x + '" cy="' + y + '" r="25" fill="transparent"/>'
    }
  }
  return out + '</svg>'
  }

  function renderMorris (ctx) {
  const { view, root } = ctx
  const p = view.position
  const key = view.id + ':' + p.ply
  if (MORRIS_PICK.key !== key) { MORRIS_PICK.key = key; MORRIS_PICK.from = null; MORRIS_PICK.to = null }
  const legal = view.your_turn ? (p.legal || view.legal || []) : []
  const mill = m => (p.explain || []).includes(m + ' (forms a mill)')
  const draw = () => {
    root.replaceChildren()
    const ch = morrisChoices(legal)
    const board = svgNode(morrisBoard(p, legal))
    board.addEventListener('click', (ev) => {
      const t = ev.target.closest('[data-m]')
      if (!t) return
      const n = t.dataset.m
      if (p.phase === 'remove' || p.phase === 'place') {
        if (ch.remove.has(n) || ch.place.has(n)) MORRIS_PICK.to = n
      } else if (MORRIS_PICK.from && legal.includes(MORRIS_PICK.from + '-' + n)) {
        MORRIS_PICK.to = n
      } else if (ch.from.has(n)) {
        MORRIS_PICK.from = n; MORRIS_PICK.to = null
      }
      draw()
    })
    const side = s => nameOf(view, s) + (s === 0 ? ' (light): ' : ' (dark): ') + p.in_hand[s] + ' in hand, ' + p.on_board[s] + ' on the board'
    root.append(el('p', { class: 'hint morris-info', text: side(0) + ' \u00b7 ' + side(1) + (p.result ? '' : ' \u00b7 ' + (MORRIS_PHASE[p.phase] || '')) }))
    if (p.last && p.last.to) {
      const step = p.last.from ? p.last.from + ' to ' + p.last.to : p.last.to
      root.append(el('p', { class: 'hint morris-info', text: 'Last: ' + nameOf(view, p.last.seat) + ' ' + step + (p.last.removed ? ', removed ' + p.last.removed : '') }))
    }
    root.append(el('div', { class: 'go-wrap' }, board))
    if (p.result) { root.append(el('p', { class: 'hint morris-info', text: p.result })); return }
    root.append(el('p', { class: 'ur-roll', text: nameOf(view, p.turn) + (p.phase === 'remove' ? ' made a mill and removes a man' : ' to move') }))
    if (!view.your_turn) return
    let move = null; let label = ''
    if (p.phase === 'remove') {
      if (MORRIS_PICK.to) { move = 'remove ' + MORRIS_PICK.to; label = 'Remove ' + MORRIS_PICK.to } else label = 'Tap one of their men (dashed red) to remove'
    } else if (p.phase === 'place') {
      if (MORRIS_PICK.to) { move = MORRIS_PICK.to; label = 'Place ' + MORRIS_PICK.to + (mill(move) ? ' (forms a mill)' : '') } else label = 'Tap an empty point'
    } else if (MORRIS_PICK.from && MORRIS_PICK.to) {
      move = MORRIS_PICK.from + '-' + MORRIS_PICK.to
      label = (p.phase === 'fly' ? 'Fly ' : 'Move ') + MORRIS_PICK.from + ' to ' + MORRIS_PICK.to + (mill(move) ? ' (forms a mill)' : '')
    } else {
      label = MORRIS_PICK.from ? 'Tap where it goes' : 'Tap one of your men'
    }
    const box = el('input', { type: 'text', maxlength: '24', autocomplete: 'off', 'aria-label': 'Or type a move', placeholder: p.phase === 'remove' ? 'remove f4' : p.phase === 'place' ? 'd2' : 'd2-d3' })
    root.append(el('div', { class: 'row go-actions' },
      el('button', { type: 'button', class: 'primary', disabled: !move, text: label, onclick: () => ctx.move(move) }),
      el('form', { class: 'row', onsubmit: (ev) => { ev.preventDefault(); const t = box.value.trim(); if (t) ctx.move(t) } }, box, el('button', { type: 'submit', text: 'Play typed move' }))))
  }
  draw()
  }

  // ------------------------------------------------------------------ Yacht

  const YACHT_PICK = { key: '', kept: new Set() }   // dice marked to keep: a tap only marks a die, never a move
  const YACHT_PIPS = {
    1: [[2, 2]],
    2: [[1, 1], [3, 3]],
    3: [[1, 1], [2, 2], [3, 3]],
    4: [[1, 1], [3, 1], [1, 3], [3, 3]],
    5: [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]],
    6: [[1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [3, 3]]
  }
  const YACHT_LABEL = { 'four of a kind': 'Four of a kind', 'full house': 'Full house', 'little straight': 'Little straight', 'big straight': 'Big straight' }
  function yachtBoxName (b) { return YACHT_LABEL[b] || b[0].toUpperCase() + b.slice(1) }

  function yachtDice (p, kept, fresh, canPick) {
    const S = 64; const G = 18; const M = 14
    const W = M * 2 + S * 5 + G * 4; const H = S + M * 2 + 18
    let out = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" class="yacht-dice" role="img" aria-label="The dice: ' + p.dice.map(Number).join(' ') + '">'
    p.dice.forEach((d, i) => {
      const x = M + i * (S + G); const keep = kept.has(i)
      const y = M + (keep ? 0 : 10)                      // a kept die sits a little higher, set aside
      out += '<rect x="' + x + '" y="' + y + '" width="' + S + '" height="' + S + '" rx="12" fill="' + (keep ? '#fff8e6' : '#fbfbf7') + '"' +
        ' stroke="' + (keep ? '#2a8fc4' : fresh.has(i) ? '#e8a92a' : '#2f2323') + '" stroke-width="' + (keep ? 4 : fresh.has(i) ? 3 : 2) + '"/>'
      for (const [cx, cy] of YACHT_PIPS[d] || []) {
        out += '<circle cx="' + (x + cx * S / 4) + '" cy="' + (y + cy * S / 4) + '" r="' + (S / 11) + '" fill="#2f2323"/>'
      }
      if (keep) out += '<text x="' + (x + S / 2) + '" y="' + (y + S + 16) + '" text-anchor="middle" font-size="12" font-weight="bold" fill="#2a8fc4">kept</text>'
      if (canPick) out += '<rect data-i="' + i + '" x="' + x + '" y="' + M + '" width="' + S + '" height="' + (S + 10) + '" fill="transparent"/>'
    })
    return out + '</svg>'
  }

  function yachtCards (view, p) {
    const n = p.players
    const head = el('tr', {}, el('th', { text: 'Box' }), Array.from({ length: n }, (_, s) =>
      el('th', { class: p.turn === s ? 'to-move' : null, text: nameOf(view, s) + (p.out.includes(s) ? ' (stopped)' : '') })))
    const rows = p.boxes.map(b => el('tr', {}, el('td', { text: yachtBoxName(b) }),
      p.cards.map(c => el('td', { class: c[b] === null ? 'open' : null, text: c[b] === null ? '\u2013' : String(c[b]) }))))
    const total = el('tr', { class: 'total' }, el('th', { text: 'Total' }), p.totals.map(t => el('th', { text: String(t) })))
    return el('table', { class: 'yacht-cards', 'aria-label': 'Scorecards' }, el('thead', {}, head), el('tbody', {}, rows, total))
  }

  function renderYacht (ctx) {
    const { view, root } = ctx
    const p = view.position
    const key = view.id + ':' + p.ply
    if (YACHT_PICK.key !== key) { YACHT_PICK.key = key; YACHT_PICK.kept = new Set() }
    const fresh = new Set(p.last && p.last.kind === 'roll' && p.last.seat === p.turn ? p.last.rolled : [])
    const canPick = Boolean(view.your_turn && p.rolls_left > 0 && !p.result)
    const draw = () => {
      root.replaceChildren()
      const kept = YACHT_PICK.kept
      if (p.result) {
        root.append(el('p', { class: 'hint', text: p.result }), yachtCards(view, p))
        return
      }
      root.append(el('p', { class: 'ur-roll', text: 'Round ' + p.round + ' of ' + p.rounds + ' \u00b7 ' + nameOf(view, p.turn) + ' to move \u00b7 ' +
        (p.rolls_left ? p.rolls_left + (p.rolls_left === 1 ? ' roll' : ' rolls') + ' left' : 'no rolls left') }))
      const dice = svgNode(yachtDice(p, kept, fresh, canPick))
      if (canPick) {
        dice.addEventListener('click', (ev) => {
          const t = ev.target.closest('[data-i]')
          if (!t) return
          const i = Number(t.dataset.i)
          if (kept.has(i)) kept.delete(i); else kept.add(i)
          draw()
        })
      }
      root.append(el('div', { class: 'go-wrap' }, dice))
      if (view.your_turn) {
        if (canPick) {
          const vals = [...kept].sort((a, b) => a - b).map(i => p.dice[i]).sort((a, b) => a - b)
          const all = vals.length === p.dice.length
          root.append(el('p', { class: 'hint', text: 'Tap dice to keep them (tap again to let go), then roll the rest. Or score a box below.' }),
            el('div', { class: 'ur-moves' }, el('button', {
              type: 'button',
              class: 'primary',
              disabled: all,
              text: all ? 'Keeping all five: score a box below' : vals.length ? 'Roll again (keeping ' + vals.join(' ') + ')' : 'Roll all',
              onclick: () => ctx.move(vals.length ? 'keep ' + vals.join(' ') : 'reroll all')
            })))
        } else {
          root.append(el('p', { class: 'hint', text: 'No rolls left: score one of your open boxes.' }))
        }
        root.append(el('div', { class: 'ur-moves yacht-options', role: 'group', 'aria-label': 'Score options' }, p.options.map(o =>
          el('button', { type: 'button', class: o.score ? 'primary' : null, text: 'Score ' + o.box + ': ' + o.score, onclick: () => ctx.move('score ' + o.box) }))))
      }
      root.append(yachtCards(view, p))
    }
    draw()
  }

  function render (ctx) {
    const k = ctx.view.position.kind
    if (k === 'lanterns') renderLanterns(ctx)
    else if (k === 'bottle') renderBottle(ctx)
    else if (k === 'hearts') renderHearts(ctx)
    else if (k === 'spades') renderSpades(ctx)
    else if (k === 'wordwave') renderWordWave(ctx)
    else if (k === 'go') renderGo(ctx)
    else if (k === 'dots') renderDots(ctx)
    else if (k === 'seabattle') renderSeaBattle(ctx)
    else if (k === 'ur') renderUr(ctx)
    else if (k === 'hnefatafl') renderHnefatafl(ctx)
    else if (k === 'solitaire') renderSolitaire(ctx)
    else if (k === 'spider') renderSpider(ctx)
    else if (k === 'mancala') renderMancala(ctx)
    else if (k === 'backgammon') renderBackgammon(ctx)
    else if (k === 'chess') renderChess(ctx)
    else if (k === 'reversi') renderReversi(ctx)
    else if (k === 'morris') renderMorris(ctx)
    else if (k === 'yacht') renderYacht(ctx)
    else if (k === 'hexplorers') renderHexplorers(ctx)
  }

  // What to do now, for the line under the table.
  function tip (view) {
    const p = view.position
    if (p.kind === 'lanterns') return ' Give someone a hint, play one of your lanterns, or let one go.'
    if (p.kind === 'bottle') return p.phase === 'vote' ? ' Say whether the story goes on the shelf.' : ' Read the line before yours and add to the story.'
    if (p.kind === 'hearts') return p.phase === 'pass' ? ' Choose three cards to pass.' : (p.trick.length ? ' Follow suit if you can.' : ' Lead a card.')
    if (p.kind === 'spades') return p.phase === 'bid' ? ' Bid how many tricks you expect to take, or nil.' : (p.trick.length ? ' Follow suit if you can; spades are trumps.' : ' Lead a card.')
    if (p.kind === 'solitaire') return ' Your game: take as long as you like.'
    if (p.kind === 'spider') return ' Your game: build down in any suit, move one-suit runs, and clear eight full runs.'
    if (p.kind === 'go') return p.passes ? ' The other player passed: pass too to end and score the game, or play on.' : ' Tap a point, then play it, or pass.'
    if (p.kind === 'wordwave') return ' Choose one word: everyone is trying to land on the same one.'
    if (p.kind === 'dots') return ' Tap a line between two dots, then draw it. Close a box and you go again.'
    if (p.kind === 'hnefatafl') return p.turn === 0 ? ' Attackers: surround the King. Tap a piece, then where it goes.' : ' Defenders: get the King to a corner. Tap a piece, then where it goes.'
    if (p.kind === 'ur') return ' Pick one of your moves below the board.'
    if (p.kind === 'chess') return p.check ? ' You\'re in check: tap a piece that can get you out of it.' : ' Tap one of your pieces, then where it goes.'
    if (p.kind === 'backgammon') return ' Tap a checker\'s point, then where it goes. Use as many dice as you can.'
    if (p.kind === 'reversi') return ' Tap a dotted square to see how many discs it flips, then play it.'
    if (p.kind === 'morris') return p.phase === 'remove' ? ' You made a mill: tap one of their men to remove it.' : p.phase === 'place' ? ' Tap an empty point to place a man. Three in a row is a mill.' : p.phase === 'fly' ? ' You have 3 men left: tap one, then any empty point.' : ' Tap one of your men, then the neighboring point it goes to. Three in a row is a mill.'
    if (p.kind === 'yacht') return p.rolls_left ? ' Tap dice to keep them, then roll the rest, or score a box below.' : ' No rolls left: score one of your open boxes.'
    if (p.kind === 'mancala') return ' Tap one of your pits, then sow it. Last seed in your store and you go again.'
    if (p.kind === 'seabattle') return p.can_shuffle ? ' Tap a square of their sea and fire. Before your first shot you can move your boats around.' : ' Tap a square of their sea, then fire.'
    return ''
  }

  window.BeachGames = { render, tip, KINDS: ['lanterns', 'bottle', 'hearts', 'spades', 'wordwave', 'go', 'dots', 'seabattle', 'ur', 'hnefatafl', 'solitaire', 'spider', 'mancala', 'backgammon', 'chess', 'reversi', 'morris', 'yacht', 'hexplorers'] }
})()
