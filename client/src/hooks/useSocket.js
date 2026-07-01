import { useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';

const SOCKET_URL = undefined;

export function useSocket(roomId) {
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [roomError, setRoomError] = useState(null);
  const [state, setState] = useState({
    roomId: roomId || '',
    cloud: [],
    question: 'Как настроение?',
    online: 0,
    slam: { active: false, top: [] },
  });

  useEffect(() => {
    if (!roomId) return;

    const socket = io(SOCKET_URL, {
      path: '/socket.io/',
      query: { roomId: roomId.toLowerCase() },
      transports: ['polling', 'websocket'],
      reconnection: true,
      reconnectionAttempts: Infinity,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('state', (payload) => setState(payload));
    socket.on('room_error', () => setRoomError('invalid_room'));
    socket.on('room_closed', ({ reason }) => {
      setRoomError(reason || 'closed');
      setConnected(false);
      socket.disconnect();
    });

    return () => {
      socket.disconnect();
    };
  }, [roomId]);

  const submitWord = useCallback((word) => {
    return new Promise((resolve) => {
      const socket = socketRef.current;
      if (!socket?.connected) {
        resolve({ success: false, reason: 'disconnected' });
        return;
      }

      const handler = (result) => {
        socket.off('submit_result', handler);
        resolve(result);
      };

      socket.on('submit_result', handler);
      socket.emit('submit', { word });

      setTimeout(() => {
        socket.off('submit_result', handler);
        resolve({ success: false, reason: 'timeout' });
      }, 5000);
    });
  }, []);

  return { connected, roomError, state, submitWord };
}

export async function apiRequest(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });
  const data = await res.json();
  return { ok: res.ok, status: res.status, ...data };
}

export async function createRoom(question) {
  return apiRequest('/api/rooms', {
    method: 'POST',
    body: JSON.stringify({ question }),
  });
}
