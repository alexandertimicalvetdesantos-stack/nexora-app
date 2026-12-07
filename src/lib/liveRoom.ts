import { useCallback, useEffect, useRef, useState } from 'react';
import { auth } from './firebase';

export interface LiveRoomSyncEvent {
  roomId: string;
  fromUid: string;
  payload: Record<string, unknown>;
  ts: number;
}

/**
 * Connects to the authenticated NEXORA /ws endpoint to track real-time participants
 * inside a collaborative Universe room and relay low-latency room:sync packets.
 * Gracefully degrades to Firestore-only if the socket is unavailable.
 */
export function useLiveRoom(
  roomId: string | null,
  onSync?: (event: LiveRoomSyncEvent) => void
) {
  const [memberUids, setMemberUids] = useState<string[]>([]);
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const onSyncRef = useRef(onSync);
  onSyncRef.current = onSync;

  useEffect(() => {
    if (!roomId || !auth.currentUser) {
      setMemberUids([]);
      setConnected(false);
      return;
    }

    let closed = false;
    let ws: WebSocket | null = null;

    const connect = async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token || closed) return;
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        ws = new WebSocket(`${proto}//${window.location.host}/ws`);
        wsRef.current = ws;

        ws.onopen = () => {
          ws?.send(JSON.stringify({ type: 'auth', token }));
        };

        ws.onmessage = (evt) => {
          try {
            const msg = JSON.parse(String(evt.data || '{}')) as Record<string, unknown>;
            if (msg.type === 'auth:ok') {
              setConnected(true);
              ws?.send(JSON.stringify({ type: 'room:join', roomId }));
            } else if (msg.type === 'room:members' && msg.roomId === roomId) {
              setMemberUids(Array.isArray(msg.memberUids) ? (msg.memberUids as string[]) : []);
            } else if (msg.type === 'room:sync' && msg.roomId === roomId) {
              onSyncRef.current?.({
                roomId: String(msg.roomId),
                fromUid: String(msg.fromUid || ''),
                payload: (msg.payload as Record<string, unknown>) || {},
                ts: Number(msg.ts || Date.now()),
              });
            }
          } catch {
            // ignore malformed packet
          }
        };

        ws.onclose = () => {
          setConnected(false);
        };
        ws.onerror = () => {
          setConnected(false);
        };
      } catch {
        setConnected(false);
      }
    };

    connect();

    return () => {
      closed = true;
      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: 'room:leave', roomId }));
        } catch {
          // ignore
        }
      }
      ws?.close();
      wsRef.current = null;
      setConnected(false);
    };
  }, [roomId]);

  const sendSync = useCallback(
    (payload: Record<string, unknown>) => {
      const ws = wsRef.current;
      if (!roomId || !ws || ws.readyState !== WebSocket.OPEN) return false;
      ws.send(JSON.stringify({ type: 'room:sync', roomId, payload }));
      return true;
    },
    [roomId]
  );

  return { memberUids, connected, sendSync };
}
