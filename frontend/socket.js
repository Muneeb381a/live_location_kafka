/* global io, BACKEND_URL, LOCATION_INTERVAL_MS, STALE_TIMEOUT_MS */
'use strict'

;(function () {
  let socket       = null
  let sendInterval = null
  let isSharing    = false
  let currentUser  = null
  const userMap    = new Map()  // userId → { userId, username, lat, lng, timestamp }

  /* ── DOM refs ── */
  const connPill   = document.getElementById('conn-pill')
  const connLabel  = document.getElementById('conn-label')
  const usersCount = document.getElementById('users-count')
  const panelCount = document.getElementById('panel-count')
  const userList   = document.getElementById('user-list')
  const emptyMsg   = document.getElementById('user-list-empty')
  const shareFab   = document.getElementById('share-fab')
  const fabBtn     = document.getElementById('fab-btn')
  const fabLabel   = document.getElementById('fab-label')
  const overlay    = document.getElementById('overlay')

  /* ── Helper: user color from id ── */
  function userColor(userId) {
    const palette = [
      '#58a6ff','#3fb950','#f0883e','#a371f7',
      '#56d364','#79c0ff','#ffa657','#bc8cff'
    ]
    let h = 0
    for (let i = 0; i < userId.length; i++) h = (h * 31 + userId.charCodeAt(i)) | 0
    return palette[Math.abs(h) % palette.length]
  }

  /* ── Helper: initials ── */
  function initials(name) {
    return name.split(/\s+/).map(w => w[0] || '').join('').toUpperCase().slice(0, 2) || '?'
  }

  /* ── Toast notifications ── */
  function toast(msg, type = 'info', duration = 3500) {
    const area = document.getElementById('toast-area')
    const el   = document.createElement('div')
    el.className = 'toast toast-' + type
    el.textContent = msg
    area.appendChild(el)
    setTimeout(() => {
      el.classList.add('toast-out')
      el.addEventListener('animationend', () => el.remove(), { once: true })
    }, duration)
  }

  /* ── Connection status ── */
  function setConnState(state, label) {
    connPill.className  = 'conn-pill state-' + state
    connLabel.textContent = label
  }

  /* ── Render side panel user list ── */
  function renderUserList() {
    const count = userMap.size
    panelCount.textContent = count
    usersCount.textContent = count

    if (count === 0) {
      userList.innerHTML = ''
      userList.appendChild(emptyMsg)
      return
    }

    if (emptyMsg.parentNode === userList) userList.removeChild(emptyMsg)

    const existing = new Set()
    userList.querySelectorAll('.user-item').forEach(el => existing.add(el.dataset.uid))

    for (const [uid, u] of userMap) {
      existing.delete(uid)
      let item = userList.querySelector('[data-uid="' + uid + '"]')
      const isSelf = currentUser && uid === currentUser.id
      const color  = isSelf ? '#a371f7' : userColor(uid)
      const ago    = timeAgo(u.timestamp)

      if (!item) {
        item = document.createElement('div')
        item.className = 'user-item' + (isSelf ? ' is-self' : '')
        item.dataset.uid = uid
        item.innerHTML = `
          <div class="ui-avatar" style="background:${color}20;color:${color};border-color:${color}30">
            ${escHtml(initials(u.username))}
          </div>
          <div class="ui-body">
            <div class="ui-name">${escHtml(u.username)}</div>
            <div class="ui-meta">
              <span class="ui-status-dot" style="background:${color}"></span>
              <span class="ui-time">${ago}</span>
            </div>
          </div>
          <button class="ui-center-btn" title="Center on map" onclick="window.mapTracker&&window.mapTracker.flyTo('${escHtml(uid)}')">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
              <circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>
            </svg>
          </button>`
        userList.appendChild(item)
      } else {
        item.querySelector('.ui-time').textContent = ago
      }
    }

    existing.forEach(uid => {
      const el = userList.querySelector('[data-uid="' + uid + '"]')
      if (el) el.remove()
    })
  }

  function timeAgo(ts) {
    if (!ts) return 'just now'
    const s = Math.floor((Date.now() - ts) / 1000)
    if (s < 10)  return 'just now'
    if (s < 60)  return s + 's ago'
    if (s < 3600) return Math.floor(s / 60) + 'm ago'
    return Math.floor(s / 3600) + 'h ago'
  }

  function escHtml(str) {
    return String(str)
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
  }

  /* ── FAB state management ── */
  function setFabState(state) {
    const icons = {
      share: fabBtn.querySelector('.fab-icon-share'),
      stop:  fabBtn.querySelector('.fab-icon-stop'),
      spin:  fabBtn.querySelector('.fab-icon-spin')
    }

    Object.values(icons).forEach(el => { if (el) el.style.display = 'none' })
    fabBtn.className = 'fab fab-' + state

    if (state === 'idle') {
      icons.share.style.display = 'block'
      fabLabel.textContent = 'Share location'
    } else if (state === 'acquiring') {
      icons.spin.style.display = 'block'
      fabLabel.textContent = 'Acquiring…'
    } else if (state === 'sharing') {
      icons.stop.style.display  = 'block'
      fabLabel.textContent = 'Sharing — tap to stop'
    }
  }

  /* ── Location sending ── */
  function startSending() {
    if (sendInterval) return
    if (!navigator.geolocation) {
      toast('Geolocation is not supported by your browser', 'error')
      return
    }

    setFabState('acquiring')

    const doSend = () => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (!socket || !socket.connected) return
          const lat = pos.coords.latitude
          const lng = pos.coords.longitude

          socket.emit('send-location', { lat, lng })
          setFabState('sharing')

          if (currentUser) {
            const event = {
              userId:    currentUser.id,
              username:  currentUser.firstName + (currentUser.lastName ? ' ' + currentUser.lastName : ''),
              lat, lng,
              timestamp: Date.now(),
              isSelf:    true
            }
            if (window.mapTracker) window.mapTracker.updateMarker(event)
            userMap.set(currentUser.id, event)
            renderUserList()
          }
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            toast('Location access denied. Please allow location in your browser settings.', 'warn', 6000)
            stopSending()
          } else {
            toast('Location error: ' + err.message, 'error')
          }
        },
        { enableHighAccuracy: true, timeout: 7000, maximumAge: 2000 }
      )
    }

    doSend()
    sendInterval = setInterval(doSend, LOCATION_INTERVAL_MS)
    isSharing = true
  }

  function stopSending() {
    if (sendInterval) { clearInterval(sendInterval); sendInterval = null }
    isSharing = false
    setFabState('idle')
    if (currentUser) {
      userMap.delete(currentUser.id)
      if (window.mapTracker) window.mapTracker.removeMarker(currentUser.id)
      renderUserList()
    }
  }

  /* ── Socket connection ── */
  function connect() {
    setConnState('connecting', 'Connecting')

    socket = io(BACKEND_URL, {
      withCredentials: true,
      transports: ['polling', 'websocket']
    })

    socket.on('connect', () => {
      setConnState('connected', 'Connected')
      shareFab.style.display = 'flex'
    })

    socket.on('disconnect', () => {
      setConnState('disconnected', 'Disconnected')
      stopSending()
      userMap.clear()
      renderUserList()
      if (window.mapTracker) window.mapTracker.clearAll()
    })

    socket.on('connect_error', (err) => {
      const msg = err && err.message ? err.message : ''
      const isAuthErr = msg === 'Unauthorized' || msg === 'Invalid token' || msg === 'Email not verified'

      if (isAuthErr) {
        socket.disconnect()
        stopSending()
        shareFab.style.display = 'none'
        userMap.clear()
        renderUserList()
        if (window.mapTracker) window.mapTracker.clearAll()
        document.getElementById('user-chip').style.display  = 'none'
        document.getElementById('btn-login').style.display  = 'inline-block'
        document.getElementById('btn-logout').style.display = 'none'
        overlay.classList.remove('hidden')
        setConnState('disconnected', 'Session expired')
        toast('Your session expired. Please sign in again.', 'warn', 5000)
        return
      }

      setConnState('disconnected', 'Disconnected')
    })

    socket.on('users:count', ({ count }) => {
      usersCount.textContent = count
    })

    socket.on('receive-location', (event) => {
      if (!event || typeof event.lat !== 'number' || typeof event.lng !== 'number') return

      const isSelf = currentUser && event.userId === currentUser.id
      userMap.set(event.userId, { ...event, isSelf })
      renderUserList()

      if (window.mapTracker) window.mapTracker.updateMarker({ ...event, isSelf })
    })

    socket.on('user:left', ({ userId }) => {
      userMap.delete(userId)
      renderUserList()
      if (window.mapTracker) window.mapTracker.removeMarker(userId)
    })
  }

  /* ── Panel toggle ── */
  document.getElementById('panel-toggle').addEventListener('click', () => {
    document.getElementById('side-panel').classList.toggle('collapsed')
  })

  /* ── Public API ── */
  window.locationTracker = {
    toggleSharing() {
      if (isSharing) stopSending()
      else startSending()
    },
    setSharing(enabled) {
      if (enabled) startSending()
      else stopSending()
    }
  }

  /* ── Init: check auth ── */
  async function init() {
    setConnState('connecting', 'Checking session…')

    try {
      const res = await fetch(BACKEND_URL + '/auth/me', { credentials: 'include' })
        .catch(() => null)

      if (!res || !res.ok) throw new Error('unauthenticated')

      const user = await res.json()
      currentUser = user
      window.currentUserId = user.id

      const displayName = user.firstName + (user.lastName ? ' ' + user.lastName : '')
      const color       = '#a371f7'

      document.getElementById('user-name').textContent = displayName
      document.getElementById('user-avatar').textContent = initials(displayName)
      document.getElementById('user-avatar').style.background = color + '20'
      document.getElementById('user-avatar').style.color      = color
      document.getElementById('user-chip').style.display  = 'flex'
      document.getElementById('btn-login').style.display  = 'none'
      document.getElementById('btn-logout').style.display = 'inline-block'
      overlay.classList.add('hidden')

      connect()
    } catch {
      setConnState('disconnected', 'Not signed in')
      overlay.classList.remove('hidden')
    }
  }

  /* Refresh "time ago" labels every 30s */
  setInterval(() => { if (userMap.size > 0) renderUserList() }, 30000)

  init()
})()
