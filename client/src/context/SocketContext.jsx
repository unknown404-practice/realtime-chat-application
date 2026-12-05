import { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext.jsx';

const SocketContext = createContext(null);

const SOCKET_URL = (import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL || '').replace(
  /\/$/,
  ''
);

export function SocketProvider({ children }) {
  const { token, isAuthenticated } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState('disconnected');
  const [onlineUserIds, setOnlineUserIds] = useState(() => new Set());

  useEffect(() => {
    if (!isAuthenticated || !token) {
      setSocket(null);
      setConnectionStatus('disconnected');
      setOnlineUserIds(new Set());
      return;
    }

    setConnectionStatus('connecting');
    const instance = io(SOCKET_URL || undefined, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    const onConnect = () => setConnectionStatus('connected');
    const onDisconnect = () => {
      setConnectionStatus('reconnecting');
      setOnlineUserIds(new Set());
    };
    const onConnectError = () => {
      setConnectionStatus('reconnecting');
      setOnlineUserIds(new Set());
    };
    const onPresenceState = ({ onlineUserIds: ids } = {}) => {
      setOnlineUserIds(new Set((ids || []).map((id) => String(id))));
    };
    const onPresenceUpdate = ({ userId, isOnline } = {}) => {
      if (!userId) return;
      const uid = String(userId);
      setOnlineUserIds((prev) => {
        const next = new Set(prev);
        if (isOnline) next.add(uid);
        else next.delete(uid);
        return next;
      });
    };

    const syncPresenceIfVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (instance.connected) {
        instance.emit('presence:sync');
      } else {
        instance.connect();
      }
    };

    const onBrowserOffline = () => {
      setConnectionStatus('reconnecting');
      setOnlineUserIds(new Set());
    };

    instance.on('connect', onConnect);
    instance.on('disconnect', onDisconnect);
    instance.on('connect_error', onConnectError);
    instance.on('presence:state', onPresenceState);
    instance.on('presence:update', onPresenceUpdate);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', syncPresenceIfVisible);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', syncPresenceIfVisible);
      window.addEventListener('offline', onBrowserOffline);
    }

    setSocket(instance);

    return () => {
      instance.off('connect', onConnect);
      instance.off('disconnect', onDisconnect);
      instance.off('connect_error', onConnectError);
      instance.off('presence:state', onPresenceState);
      instance.off('presence:update', onPresenceUpdate);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', syncPresenceIfVisible);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', syncPresenceIfVisible);
        window.removeEventListener('offline', onBrowserOffline);
      }
      instance.disconnect();
      setSocket(null);
    };
  }, [isAuthenticated, token]);

  return (
    <SocketContext.Provider value={{ socket, connectionStatus, onlineUserIds }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used inside SocketProvider');
  return ctx;
}
