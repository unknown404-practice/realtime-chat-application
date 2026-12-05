export function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function Avatar({ name, color = '#DFFF00', isOnline = null, isGroup = false, size = 40 }) {
  return (
    <div
      style={{
        position: 'relative',
        width: size,
        height: size,
        minWidth: size,
        border: '2px solid var(--ink)',
        backgroundColor: isGroup ? 'var(--lilac)' : color || 'var(--acid)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: 'var(--font-display)',
        fontWeight: 700,
        fontSize: size > 36 ? '0.95rem' : '0.8rem',
        color: 'var(--ink)',
        userSelect: 'none',
      }}
      aria-hidden="true"
    >
      {isGroup ? 'GRP' : getInitials(name)}
      {isOnline !== null && (
        <span
          title={isOnline ? 'Online' : 'Offline'}
          data-status={isOnline ? 'online' : 'offline'}
          style={{
            position: 'absolute',
            bottom: -4,
            right: -4,
            width: 12,
            height: 12,
            border: '2px solid var(--ink)',
            backgroundColor: isOnline ? 'var(--acid)' : 'var(--surface-alt)',
            borderRadius: isOnline ? '50%' : '0px',
          }}
        />
      )}
    </div>
  );
}
