import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { WebSocket, WebSocketServer } from 'ws'

const port = Number(process.env.PORT ?? 4174)
const host = process.env.HOST ?? '127.0.0.1'
const sessionLifetimeMs = 2 * 60 * 60 * 1000
const sessions = new Map()
const workRequests = new Map()
const websocketServer = new WebSocketServer({ noServer: true, maxPayload: 4096 })

function sendJson(response, status, value) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  response.end(JSON.stringify(value))
}

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}

function validateWorkRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'A work request is required.'
  if (typeof body.workDescription !== 'string' || body.workDescription.trim().length < 10 || body.workDescription.trim().length > 500) {
    return 'Describe the work in 10 to 500 characters.'
  }
  if (!isValidDate(body.preferredDate)) return 'Choose a valid preferred date.'
  if (typeof body.budgetRange !== 'string' || !['₹500 - ₹1,000', '₹1,000 - ₹3,000', 'Above ₹3,000'].includes(body.budgetRange)) {
    return 'Choose a valid budget range.'
  }
  if (typeof body.serviceAddress !== 'string' || body.serviceAddress.trim().length < 5 || body.serviceAddress.trim().length > 300) {
    return 'Enter a complete repair location.'
  }
  if (body.professionalId !== undefined && (!Number.isInteger(body.professionalId) || body.professionalId < 1)) {
    return 'A valid professional ID is required.'
  }
  return ''
}

function publicWorkRequest(request) {
  return {
    id: request.id,
    professionalId: request.professionalId,
    professionalName: request.professionalName,
    workDescription: request.workDescription,
    preferredDate: request.preferredDate,
    budgetRange: request.budgetRange,
    serviceAddress: request.serviceAddress,
    status: request.status,
    createdAt: request.createdAt,
  }
}

async function readJson(request, maximumBytes = 2048) {
  const chunks = []
  let length = 0
  for await (const chunk of request) {
    length += chunk.length
    if (length > maximumBytes) throw new RangeError('Request body is too large.')
    chunks.push(chunk)
  }

  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function closeSession(code, reason) {
  const session = sessions.get(code)
  if (!session) return
  session.closed = true
  for (const socket of session.participants.values()) {
    if (socket.readyState === WebSocket.OPEN) socket.close(1000, reason)
  }
  sessions.delete(code)
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost')

  if (request.method === 'GET' && url.pathname === '/health') {
    sendJson(response, 200, { status: 'ok' })
    return
  }

  if (request.method === 'POST' && url.pathname === '/api/work-requests') {
    let body
    try {
      body = await readJson(request, 8192)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invalid request body.'
      sendJson(response, error instanceof RangeError ? 413 : 400, { error: message })
      return
    }

    const validationError = validateWorkRequest(body)
    if (validationError) {
      sendJson(response, 400, { error: validationError })
      return
    }

    const id = randomBytes(12).toString('base64url')
    const workRequest = {
      id,
      professionalId: body.professionalId,
      professionalName: typeof body.professionalName === 'string' ? body.professionalName.trim().slice(0, 100) : '',
      workDescription: body.workDescription.trim(),
      preferredDate: body.preferredDate,
      budgetRange: body.budgetRange,
      serviceAddress: body.serviceAddress.trim(),
      status: 'Pending',
      createdAt: Date.now(),
    }
    workRequests.set(id, workRequest)
    sendJson(response, 201, { request: publicWorkRequest(workRequest) })
    return
  }

  if (request.method === 'GET' && url.pathname === '/api/work-requests/pending') {
    const pending = [...workRequests.values()]
      .filter((workRequest) => workRequest.status === 'Pending')
      .sort((left, right) => right.createdAt - left.createdAt)[0]
    sendJson(response, 200, { request: pending ? publicWorkRequest(pending) : null })
    return
  }

  const workRequestMatch = url.pathname.match(/^\/api\/work-requests\/([A-Za-z0-9_-]+)\/(accept|decline)$/)
  if (request.method === 'POST' && workRequestMatch) {
    const workRequest = workRequests.get(workRequestMatch[1])
    if (!workRequest) {
      sendJson(response, 404, { error: 'Work request was not found.' })
      return
    }
    if (workRequest.status !== 'Pending') {
      sendJson(response, 409, { error: `This work request is already ${workRequest.status.toLowerCase()}.` })
      return
    }
    workRequest.status = workRequestMatch[2] === 'accept' ? 'Accepted' : 'Declined'
    sendJson(response, 200, { request: publicWorkRequest(workRequest) })
    return
  }

  if (request.method === 'POST' && url.pathname === '/api/tracking-sessions') {
    let body
    try {
      body = await readJson(request)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invalid request body.'
      sendJson(response, error instanceof RangeError ? 413 : 400, { error: message })
      return
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)
      || body.accepted !== true || typeof body.jobId !== 'string' || body.jobId.length > 100) {
      sendJson(response, 400, { error: 'A job ID and accepted job status are required to start sharing.' })
      return
    }
    if (sessions.size >= 1000) {
      sendJson(response, 503, { error: 'Live tracking is temporarily at capacity.' })
      return
    }

    const code = randomBytes(24).toString('base64url')
    const expiresAt = Date.now() + sessionLifetimeMs
    sessions.set(code, { jobId: body.jobId, expiresAt, participants: new Map(), locations: new Map() })
    sendJson(response, 201, { code, expiresAt })
    return
  }

  const stopMatch = url.pathname.match(/^\/api\/tracking-sessions\/([A-Za-z0-9_-]+)$/)
  if (request.method === 'DELETE' && stopMatch) {
    if (!sessions.has(stopMatch[1])) {
      sendJson(response, 404, { error: 'Tracking session was not found or has expired.' })
      return
    }
    closeSession(stopMatch[1], 'Tracking ended by a participant.')
    sendJson(response, 200, { status: 'stopped' })
    return
  }

  sendJson(response, 404, { error: 'Not found.' })
})

server.on('upgrade', (request, socket, head) => {
  const url = new URL(request.url ?? '/', 'http://localhost')
  const code = url.searchParams.get('code') ?? ''
  const role = url.searchParams.get('role')
  const session = sessions.get(code)

  if (url.pathname !== '/ws' || !session || session.closed || session.expiresAt <= Date.now() || !['customer', 'professional'].includes(role ?? '')) {
    socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n')
    socket.destroy()
    return
  }

  websocketServer.handleUpgrade(request, socket, head, (client) => {
    websocketServer.emit('connection', client, request, code, role)
  })
})

websocketServer.on('connection', (client, _request, code, role) => {
  const session = sessions.get(code)
  if (!session || session.closed) {
    client.close(1008, 'Tracking session expired.')
    return
  }

  const otherRole = role === 'customer' ? 'professional' : 'customer'
  const previousClient = session.participants.get(role)
  if (previousClient && previousClient.readyState === WebSocket.OPEN) {
    previousClient.close(1008, 'This tracking session was opened on another device.')
  }
  session.participants.set(role, client)
  client.send(JSON.stringify({ type: 'connected', role, peerConnected: session.participants.get(otherRole)?.readyState === WebSocket.OPEN }))

  const peer = session.participants.get(otherRole)
  if (peer?.readyState === WebSocket.OPEN) peer.send(JSON.stringify({ type: 'peer-connected', role }))
  const peerLocation = session.locations.get(otherRole)
  if (peerLocation) client.send(JSON.stringify(peerLocation))

  let lastLocationAt = 0
  client.on('message', (buffer) => {
    let message
    try {
      message = JSON.parse(buffer.toString())
    } catch {
      client.close(1007, 'Invalid message format.')
      return
    }

    if (!message || typeof message !== 'object' || Array.isArray(message)
      || sessions.get(code) !== session || session.closed
      || message.type !== 'location'
      || !Number.isFinite(message.latitude) || message.latitude < -90 || message.latitude > 90
      || !Number.isFinite(message.longitude) || message.longitude < -180 || message.longitude > 180
      || !Number.isFinite(message.accuracy) || message.accuracy < 0) {
      client.send(JSON.stringify({ type: 'error', message: 'Invalid location update.' }))
      return
    }

    const now = Date.now()
    if (now - lastLocationAt < 500) return
    lastLocationAt = now

    const update = {
      type: 'location',
      role,
      latitude: message.latitude,
      longitude: message.longitude,
      accuracy: message.accuracy,
      timestamp: now,
    }
    session.locations.set(role, update)
    const recipient = session.participants.get(otherRole)
    if (recipient?.readyState === WebSocket.OPEN) recipient.send(JSON.stringify(update))
  })

  client.on('close', () => {
    if (session.participants.get(role) === client) session.participants.delete(role)
    const connectedPeer = session.participants.get(otherRole)
    if (connectedPeer?.readyState === WebSocket.OPEN) connectedPeer.send(JSON.stringify({ type: 'peer-disconnected', role }))
  })

  client.on('error', (error) => console.error('Tracking socket error:', error.message))
})

const cleanupTimer = setInterval(() => {
  const now = Date.now()
  for (const [code, session] of sessions) {
    if (session.expiresAt <= now) closeSession(code, 'Tracking session expired.')
  }
  const requestCutoff = Date.now() - 24 * 60 * 60 * 1000
  for (const [id, workRequest] of workRequests) {
    if (workRequest.createdAt <= requestCutoff) workRequests.delete(id)
  }
}, 60_000)
cleanupTimer.unref()

server.listen(port, host, () => {
  console.log(`Kalahub live-location relay listening on http://${host}:${port}`)
})
