if (!global.activeSessions) {
  global.activeSessions = new Map();
}

const SESSION_TIMEOUT_MS = 60000; // 60 seconds (resistant to temporary disconnects)

export function registerHeartbeat(userId, role, channelId = null) {
  if (!userId) return;
  const channelKey = channelId ? parseInt(channelId, 10) : 'global';
  const key = `presence:${channelKey}:${role}:${userId}`;
  global.activeSessions.set(key, Date.now());
  
  pruneSessions();
}

export function pruneSessions() {
  const now = Date.now();
  for (const [key, timestamp] of global.activeSessions.entries()) {
    if (now - timestamp > SESSION_TIMEOUT_MS) {
      global.activeSessions.delete(key);
    }
  }
}

export function getActiveCounts(channelId = null) {
  pruneSessions();
  
  const uniqueModerators = new Set();
  const uniqueViewers = new Set();
  
  const targetChannel = channelId ? parseInt(channelId, 10) : null;
  
  for (const key of global.activeSessions.keys()) {
    // Key format: presence:channelKey:role:userId
    const parts = key.split(':');
    if (parts.length < 4) continue;
    
    const channelKey = parts[1];
    const role = parts[2];
    const userId = parts[3];
    
    if (role === 'moderator') {
      uniqueModerators.add(userId);
    } else if (role === 'viewer') {
      if (targetChannel === null || channelKey === targetChannel.toString()) {
        uniqueViewers.add(userId);
      }
    }
  }
  
  return {
    moderators: uniqueModerators.size,
    viewers: uniqueViewers.size
  };
}
