export class PresenceStore {
  constructor() {
    this.userSockets = new Map();
  }

  addSocket(userId, socketId) {
    const key = String(userId);
    let set = this.userSockets.get(key);
    const wasOffline = !set || set.size === 0;
    if (!set) {
      set = new Set();
      this.userSockets.set(key, set);
    }
    set.add(socketId);
    return wasOffline;
  }

  removeSocket(userId, socketId) {
    const key = String(userId);
    const set = this.userSockets.get(key);
    if (!set) return false;
    set.delete(socketId);
    if (set.size === 0) {
      this.userSockets.delete(key);
      return true;
    }
    return false;
  }

  isOnline(userId) {
    const set = this.userSockets.get(String(userId));
    return Boolean(set && set.size > 0);
  }

  getOnlineUserIds() {
    return Array.from(this.userSockets.keys());
  }
}
