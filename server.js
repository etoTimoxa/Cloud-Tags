const express = require('express');
const http = require('http');
const path = require('path');
const os = require('os');
const cors = require('cors');
const { Server } = require('socket.io');
const RoomManager = require('./roomManager');
const { EMPTY_ROOM_IDLE_MS } = require('./roomManager');

const PORT = process.env.PORT || 3000;
const SPAM_COOLDOWN_MS = 3000;
const BROADCAST_INTERVAL_MS = 500;
const ONLINE_WINDOW_MS = 5 * 60 * 1000;
const SLAM_DURATION_MS = 35000;

const roomManager = new RoomManager();
const app = express();
const server = http.createServer(app);

const isDev = process.env.NODE_ENV !== 'production';

function corsOrigin(origin, callback) {
  if (!origin || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    callback(null, true);
  } else {
    callback(null, false);
  }
}

const io = new Server(server, {
  cors: isDev ? { origin: corsOrigin, methods: ['GET', 'POST'] } : false,
});

/** @type {Map<string, number>} roomId:ip -> last submit */
const spamTracker = new Map();

/** @type {Map<string, number>} roomId:ip -> last seen */
const onlineTracker = new Map();

/** @type {Map<string, NodeJS.Timeout>} roomId -> slam timeout */
const slamTimers = new Map();

function log(message, data) {
  const ts = new Date().toISOString();
  if (data !== undefined) {
    console.log(`[${ts}] ${message}`, data);
  } else {
    console.log(`[${ts}] ${message}`);
  }
}

function getClientIpFromSocket(socket) {
  const forwarded = socket.handshake.headers['x-forwarded-for'];
  if (forwarded) {
    return String(forwarded).split(',')[0].trim();
  }
  return socket.handshake.address || 'unknown';
}

function spamKey(roomId, ip) {
  return `${roomId}:${ip}`;
}

function isSpamming(roomId, ip) {
  const last = spamTracker.get(spamKey(roomId, ip));
  if (!last) return false;
  return Date.now() - last < SPAM_COOLDOWN_MS;
}

function recordSubmission(roomId, ip) {
  spamTracker.set(spamKey(roomId, ip), Date.now());
}

function trackOnline(roomId, ip) {
  onlineTracker.set(spamKey(roomId, ip), Date.now());
}

function getOnlineCount(roomId) {
  const now = Date.now();
  let count = 0;
  const prefix = `${roomId}:`;
  for (const [key, ts] of onlineTracker.entries()) {
    if (!key.startsWith(prefix)) continue;
    if (now - ts < ONLINE_WINDOW_MS) {
      count++;
    } else {
      onlineTracker.delete(key);
    }
  }
  return count;
}

function getLocalIp() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

function buildState(roomId) {
  const room = roomManager.getRoom(roomId);
  if (!room) return null;

  return {
    roomId,
    cloud: room.store.getCloud(),
    question: room.store.getQuestion(),
    online: getOnlineCount(roomId),
    slam: room.store.getSlamState(),
  };
}

function broadcastRoom(roomId) {
  const state = buildState(roomId);
  if (state) {
    io.to(roomId).emit('state', state);
  }
}

function purgeRoomTrackers(roomId) {
  const prefix = `${roomId}:`;
  for (const key of spamTracker.keys()) {
    if (key.startsWith(prefix)) spamTracker.delete(key);
  }
  for (const key of onlineTracker.keys()) {
    if (key.startsWith(prefix)) onlineTracker.delete(key);
  }
}

function closeRoom(roomId, reason) {
  const id = roomId.toLowerCase();
  if (!roomManager.getRoom(id)) return false;

  if (slamTimers.has(id)) {
    clearTimeout(slamTimers.get(id));
    slamTimers.delete(id);
  }

  io.to(id).emit('room_closed', { reason });
  roomManager.deleteRoom(id);
  purgeRoomTrackers(id);
  log('Room closed', { roomId: id, reason });
  return true;
}

function scheduleSlamClose(roomId) {
  if (slamTimers.has(roomId)) {
    clearTimeout(slamTimers.get(roomId));
  }
  const timer = setTimeout(() => {
    const room = roomManager.getRoom(roomId);
    if (room) {
      room.store.endSlam();
      closeRoom(roomId, 'slam');
    }
    slamTimers.delete(roomId);
  }, SLAM_DURATION_MS);
  slamTimers.set(roomId, timer);
}

if (isDev) {
  app.use(cors({ origin: corsOrigin }));
}

app.use(express.json());

app.post('/api/rooms', (req, res) => {
  const { question } = req.body || {};
  const { roomId, hostToken } = roomManager.createRoom(question);
  log('Room created', { roomId });
  res.json({ success: true, roomId, hostToken });
});

app.get('/api/rooms/:roomId', (req, res) => {
  const room = roomManager.getRoom(req.params.roomId);
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }
  res.json({
    roomId: req.params.roomId.toLowerCase(),
    question: room.store.getQuestion(),
    wordCount: room.store.getCloud().length,
  });
});

app.get('/api/rooms/:roomId/top', (req, res) => {
  const room = roomManager.getRoom(req.params.roomId);
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }
  res.json({ top: room.store.getTop(10) });
});

app.get('/api/rooms/:roomId/reset', (req, res) => {
  const room = roomManager.verifyHost(req.params.roomId, req.query.hostToken);
  if (!room) {
    log('Reset denied', { roomId: req.params.roomId });
    return res.status(403).json({ error: 'Forbidden' });
  }
  room.store.reset();
  roomManager.touchActivity(room);
  log('Cloud reset', { roomId: req.params.roomId });
  broadcastRoom(req.params.roomId.toLowerCase());
  res.json({ success: true });
});

app.post('/api/rooms/:roomId/question', (req, res) => {
  const { question, hostToken } = req.body || {};
  const room = roomManager.verifyHost(req.params.roomId, hostToken);
  if (!room) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (!room.store.setQuestion(question)) {
    return res.status(400).json({ error: 'Invalid question' });
  }
  roomManager.touchActivity(room);
  log('Question updated', { roomId: req.params.roomId, question: room.store.getQuestion() });
  broadcastRoom(req.params.roomId.toLowerCase());
  res.json({ success: true, question: room.store.getQuestion() });
});

app.post('/api/rooms/:roomId/slam', (req, res) => {
  const { hostToken } = req.body || {};
  const room = roomManager.verifyHost(req.params.roomId, hostToken);
  if (!room) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const cloud = room.store.getCloud();
  if (cloud.length === 0) {
    return res.status(400).json({ error: 'No words to slam' });
  }

  const top = room.store.startSlam();
  log('Final slam started', { roomId: req.params.roomId, top });
  broadcastRoom(req.params.roomId.toLowerCase());
  scheduleSlamClose(req.params.roomId.toLowerCase());
  res.json({ success: true, top, closesInMs: SLAM_DURATION_MS });
});

app.post('/api/rooms/:roomId/delete', (req, res) => {
  const { hostToken } = req.body || {};
  const room = roomManager.verifyHost(req.params.roomId, hostToken);
  if (!room) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  closeRoom(req.params.roomId.toLowerCase(), 'manual');
  res.json({ success: true });
});

const distPath = path.join(__dirname, 'client', 'dist');
app.use(express.static(distPath));

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
    return next();
  }
  res.sendFile(path.join(distPath, 'index.html'), (err) => {
    if (err) next(err);
  });
});

io.on('connection', (socket) => {
  const roomId = String(socket.handshake.query.roomId || '').toLowerCase();
  const ip = getClientIpFromSocket(socket);

  if (!roomId || !roomManager.getRoom(roomId)) {
    log('Client rejected: invalid room', { id: socket.id, roomId });
    socket.emit('room_error', { reason: 'invalid_room' });
    socket.disconnect(true);
    return;
  }

  socket.join(roomId);
  trackOnline(roomId, ip);
  log('Client connected', { id: socket.id, ip, roomId });

  const state = buildState(roomId);
  if (state) socket.emit('state', state);

  socket.on('submit', (payload) => {
    const room = roomManager.getRoom(roomId);
    if (!room) return;

    trackOnline(roomId, ip);

    if (isSpamming(roomId, ip)) {
      socket.emit('submit_result', { success: false, reason: 'cooldown' });
      return;
    }

    const result = room.store.addWord(payload?.word);
    if (!result.success) {
      log('Word rejected', { roomId, ip, reason: result.reason });
      socket.emit('submit_result', { success: false, reason: result.reason });
      return;
    }

    recordSubmission(roomId, ip);
    roomManager.touchActivity(room);
    log('Word accepted', { roomId, ip, word: result.word, count: result.count });
    socket.emit('submit_result', { success: true, word: result.word });
  });

  socket.on('disconnect', () => {
    log('Client disconnected', { id: socket.id, ip, roomId });
  });
});

setInterval(() => {
  for (const roomId of roomManager.rooms.keys()) {
    broadcastRoom(roomId);
  }
}, BROADCAST_INTERVAL_MS);

setInterval(() => {
  for (const roomId of [...roomManager.getEmptyInactiveRoomIds(EMPTY_ROOM_IDLE_MS)]) {
    closeRoom(roomId, 'inactivity');
  }
  roomManager.cleanup();
  for (const roomId of roomManager.rooms.keys()) {
    getOnlineCount(roomId);
  }
}, 60000);

function printStartupBanner() {
  const localIp = getLocalIp();
  console.log('');
  console.log('╔══════════════════════════════════════════════════════╗');
  console.log('║         Живое облако тегов — сервер запущен          ║');
  console.log('╠══════════════════════════════════════════════════════╣');
  console.log(`║  Порт:           ${String(PORT).padEnd(36)}║`);
  console.log(`║  Локальный IP:   ${localIp.padEnd(36)}║`);
  console.log('╠══════════════════════════════════════════════════════╣');
  console.log(`║  Главная:  http://${localIp}:${PORT}/`.padEnd(55) + '║');
  console.log(`║  localhost: http://localhost:${PORT}/`.padEnd(55) + '║');
  console.log('╚══════════════════════════════════════════════════════╝');
  console.log('');
}

server.listen(PORT, process.env.HOST || '0.0.0.0', () => {
  printStartupBanner();
  log('Server started', { port: PORT, env: isDev ? 'development' : 'production' });
});

module.exports = { app, server, roomManager };
