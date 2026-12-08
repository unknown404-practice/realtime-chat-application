export function logInfo(msg, meta = {}) {
  if (process.env.NODE_ENV === 'test') return;
  console.log(JSON.stringify({ level: 'info', time: new Date().toISOString(), msg, ...meta }));
}

export function logError(msg, meta = {}) {
  if (process.env.NODE_ENV === 'test') return;
  console.error(JSON.stringify({ level: 'error', time: new Date().toISOString(), msg, ...meta }));
}
