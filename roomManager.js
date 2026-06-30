const { randomBytes } = require('crypto');
const WordStore = require('./wordStore');

const ROOM_ID_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';
const ROOM_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const EMPTY_ROOM_IDLE_MS = 2 * 60 * 60 * 1000;

function generateCode(length) {
  const bytes = randomBytes(length);
  let result = '';
  for (let i = 0; i < length; i++) {
    result += ROOM_ID_CHARS[bytes[i] % ROOM_ID_CHARS.length];
  }
  return result;
}

class RoomManager {
  constructor() {
    /** @type {Map<string, { store: WordStore, hostToken: string, createdAt: number, lastActivityAt: number }>} */
    this.rooms = new Map();
  }

  createRoom(initialQuestion) {
    let roomId;
    do {
      roomId = generateCode(6);
    } while (this.rooms.has(roomId));

    const hostToken = randomBytes(16).toString('hex');
    const store = new WordStore();
    if (initialQuestion) {
      store.setQuestion(initialQuestion);
    }

    const now = Date.now();
    this.rooms.set(roomId, {
      store,
      hostToken,
      createdAt: now,
      lastActivityAt: now,
    });

    return { roomId, hostToken };
  }

  getRoom(roomId) {
    if (!roomId || typeof roomId !== 'string') return null;
    const id = roomId.toLowerCase();
    const room = this.rooms.get(id);
    if (!room) return null;

    if (Date.now() - room.createdAt > ROOM_MAX_AGE_MS) {
      this.rooms.delete(id);
      return null;
    }

    return room;
  }

  verifyHost(roomId, hostToken) {
    const room = this.getRoom(roomId);
    if (!room) return null;
    if (room.hostToken !== hostToken) return null;
    return room;
  }

  touchActivity(room) {
    room.lastActivityAt = Date.now();
  }

  deleteRoom(roomId) {
    this.rooms.delete(roomId.toLowerCase());
  }

  getEmptyInactiveRoomIds(maxIdleMs = EMPTY_ROOM_IDLE_MS) {
    const now = Date.now();
    const ids = [];
    for (const [id, room] of this.rooms.entries()) {
      if (room.store.getCloud().length === 0 && now - room.lastActivityAt > maxIdleMs) {
        ids.push(id);
      }
    }
    return ids;
  }

  cleanup() {
    const now = Date.now();
    for (const [id, room] of this.rooms.entries()) {
      if (now - room.createdAt > ROOM_MAX_AGE_MS) {
        this.rooms.delete(id);
      }
    }
  }
}

module.exports = RoomManager;
module.exports.EMPTY_ROOM_IDLE_MS = EMPTY_ROOM_IDLE_MS;
