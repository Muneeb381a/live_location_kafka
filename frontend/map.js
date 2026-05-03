/* global L, STALE_TIMEOUT_MS */
'use strict'

;(function () {
  const markers  = new Map()   // userId → L.Marker
  const lastSeen = new Map()   // userId → timestamp

  /* ── Consistent color per user ── */
  function userColor(userId) {
    const palette = [
      '#58a6ff','#3fb950','#f0883e','#a371f7',
      '#56d364','#79c0ff','#ffa657','#bc8cff'
    ]
    let h = 0
    for (let i = 0; i < userId.length; i++) h = (h * 31 + userId.charCodeAt(i)) | 0
    return palette[Math.abs(h) % palette.length]
  }

  /* ── Initials ── */
  function initials(name) {
    return name.split(/\s+/).map(w => w[0] || '').join('').toUpperCase().slice(0, 2) || '?'
  }

  function escHtml(str) {
    return String(str)
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
  }

  function relTime(ts) {
    const s = Math.floor((Date.now() - ts) / 1000)
    if (s < 10)   return 'just now'
    if (s < 60)   return s + 's ago'
    if (s < 3600) return Math.floor(s / 60) + 'm ago'
    return Math.floor(s / 3600) + 'h ago'
  }

  /* ── Map setup ── */
  const map = L.map('map', {
    center:      [20, 0],
    zoom:        3,
    zoomControl: false,
    attributionControl: true
  })

  /* CartoDB Dark Matter — perfect for dark UI */
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
    subdomains: 'abcd',
    maxZoom: 20
  }).addTo(map)

  /* Zoom control — top-right */
  L.control.zoom({ position: 'topright' }).addTo(map)

  /* ── Build marker icon ── */
  function makeIcon(username, userId, isSelf) {
    const color  = isSelf ? '#a371f7' : userColor(userId)
    const init   = escHtml(initials(username))
    const pulse  = isSelf
      ? `<div class="tm-pulse" style="color:${color}"></div>`
      : ''

    return L.divIcon({
      className: 'tm-icon',
      html: `<div class="tm-wrap">
               ${pulse}
               <div class="tm-dot" style="background:${color};box-shadow:0 2px 12px ${color}55">
                 ${init}
               </div>
               <div class="tm-label">${escHtml(username)}</div>
             </div>`,
      iconSize:   [60, 56],
      iconAnchor: [30, 17],
      tooltipAnchor: [0, -20]
    })
  }

  /* ── Tooltip content ── */
  function tipHtml(username, lat, lng, timestamp) {
    const time = timestamp ? relTime(timestamp) : ''
    const coord = lat != null
      ? `<div class="tt-coords">${lat.toFixed(5)}, ${lng.toFixed(5)}</div>`
      : ''
    return `<div class="tt-name">${escHtml(username)}</div>
            <div class="tt-time">${time}</div>
            ${coord}`
  }

  /* ── Add or update a marker ── */
  function updateMarker(event) {
    const { userId, username, lat, lng, timestamp, isSelf } = event
    if (typeof lat !== 'number' || typeof lng !== 'number') return

    const ts     = timestamp || Date.now()
    const latlng = L.latLng(lat, lng)
    lastSeen.set(userId, ts)

    if (markers.has(userId)) {
      const m = markers.get(userId)
      m.setLatLng(latlng)
      m.setIcon(makeIcon(username, userId, !!isSelf))
      if (m.getTooltip()) {
        m.setTooltipContent(tipHtml(username, lat, lng, ts))
      }
    } else {
      const m = L.marker(latlng, { icon: makeIcon(username, userId, !!isSelf) })

      m.bindTooltip(tipHtml(username, lat, lng, ts), {
        permanent:  false,
        direction:  'top',
        offset:     [0, -4],
        className:  'tracker-tip',
        opacity:    1
      })

      m.addTo(map)
      markers.set(userId, m)
    }
  }

  /* ── Remove a marker ── */
  function removeMarker(userId) {
    const m = markers.get(userId)
    if (m) { map.removeLayer(m); markers.delete(userId) }
    lastSeen.delete(userId)
  }

  /* ── Fly to a user's marker ── */
  function flyTo(userId) {
    const m = markers.get(userId)
    if (m) map.flyTo(m.getLatLng(), Math.max(map.getZoom(), 12), { duration: 1.2 })
  }

  /* ── Clear all markers ── */
  function clearAll() {
    for (const [, m] of markers) map.removeLayer(m)
    markers.clear()
    lastSeen.clear()
  }

  /* ── Stale marker cleanup ── */
  setInterval(() => {
    const cutoff = Date.now() - STALE_TIMEOUT_MS
    for (const [userId, ts] of lastSeen) {
      if (ts < cutoff) removeMarker(userId)
    }
  }, 10000)

  /* ── Expose API ── */
  window.mapTracker = { updateMarker, removeMarker, flyTo, clearAll }
})()
