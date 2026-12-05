import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { SocketProvider, useSocket } from '../context/SocketContext.jsx';

const listeners = new Map();
const mockIoInstance = {
  connected: true,
  emit: vi.fn(),
  connect: vi.fn(),
  disconnect: vi.fn(),
  on: vi.fn((event, cb) => {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(cb);
  }),
  off: vi.fn((event, cb) => {
    listeners.get(event)?.delete(cb);
  }),
};

function triggerSocket(event, payload) {
  for (const cb of listeners.get(event) || []) {
    cb(payload);
  }
}

let mockAuthState = { token: 'test-token', isAuthenticated: true };

vi.mock('socket.io-client', () => ({
  io: vi.fn(() => mockIoInstance),
}));

vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: () => mockAuthState,
}));

function SocketConsumer() {
  const { connectionStatus, onlineUserIds } = useSocket();
  return (
    <div>
      <span data-testid="status">{connectionStatus}</span>
      <span data-testid="online">{Array.from(onlineUserIds).sort().join(',')}</span>
    </div>
  );
}

describe('SocketProvider presence & lifecycle', () => {
  beforeEach(() => {
    listeners.clear();
    mockIoInstance.connected = true;
    mockIoInstance.emit.mockReset();
    mockIoInstance.connect.mockReset();
    mockIoInstance.disconnect.mockReset();
    mockAuthState = { token: 'test-token', isAuthenticated: true };
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('normalizes presence:state IDs, updates on presence:update, and clears on disconnect/offline', () => {
    render(
      <SocketProvider>
        <SocketConsumer />
      </SocketProvider>
    );

    act(() => {
      triggerSocket('connect');
      triggerSocket('presence:state', { onlineUserIds: [123, 'user-2'] });
    });

    expect(screen.getByTestId('status')).toHaveTextContent('connected');
    expect(screen.getByTestId('online')).toHaveTextContent('123,user-2');

    act(() => {
      triggerSocket('presence:update', { userId: 'user-3', isOnline: true });
    });
    expect(screen.getByTestId('online')).toHaveTextContent('123,user-2,user-3');

    act(() => {
      triggerSocket('presence:update', { userId: 'user-2', isOnline: false });
    });
    expect(screen.getByTestId('online')).toHaveTextContent('123,user-3');

    // Disconnect clears onlineUserIds to avoid stale ONLINE indicators
    act(() => {
      triggerSocket('disconnect');
    });
    expect(screen.getByTestId('status')).toHaveTextContent('reconnecting');
    expect(screen.getByTestId('online')).toHaveTextContent('');

    // Reconnect and repopulate, then simulate browser offline event
    act(() => {
      triggerSocket('connect');
      triggerSocket('presence:state', { onlineUserIds: ['user-2'] });
    });
    expect(screen.getByTestId('online')).toHaveTextContent('user-2');

    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(screen.getByTestId('status')).toHaveTextContent('reconnecting');
    expect(screen.getByTestId('online')).toHaveTextContent('');
  });

  it('emits presence:sync on visibilitychange/online when connected and calls connect() when disconnected', () => {
    render(
      <SocketProvider>
        <SocketConsumer />
      </SocketProvider>
    );

    mockIoInstance.connected = true;
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('online'));
    });
    expect(mockIoInstance.emit).toHaveBeenCalledWith('presence:sync');
    expect(mockIoInstance.emit).toHaveBeenCalledTimes(2);

    mockIoInstance.connected = false;
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(mockIoInstance.connect).toHaveBeenCalledTimes(1);
  });
});
