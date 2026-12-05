import { useEffect, useState } from 'react';
import { X, Search } from 'lucide-react';
import { usersApi } from '../api/chatApi.js';
import { getApiErrorMessage } from '../api/client.js';
import { Avatar } from './Avatar.jsx';
import './Modal.css';

export function UserSearchModal({ onClose, onSelectUser }) {
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [startingId, setStartingId] = useState(null);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const data = await usersApi.search(query.trim());
        if (active) setUsers(data.users || []);
      } catch (err) {
        if (active) setError(getApiErrorMessage(err, 'Failed to search users'));
      } finally {
        if (active) setLoading(false);
      }
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  const handlePick = async (user) => {
    setStartingId(user._id);
    setError('');
    try {
      await onSelectUser(user._id);
      onClose();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not start conversation'));
      setStartingId(null);
    }
  };

  return (
    <div className="nb-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="search-modal-title">
      <div className="nb-modal">
        <div className="nb-modal__header">
          <h2 id="search-modal-title" className="nb-modal__title">
            NEW DIRECT CHAT
          </h2>
          <button
            type="button"
            className="nb-btn"
            style={{ minHeight: 36, padding: '4px 10px' }}
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <div className="nb-modal__body">
          <div style={{ position: 'relative' }}>
            <label htmlFor="user-search-input" className="sr-only">
              Search users by name or email
            </label>
            <input
              id="user-search-input"
              className="nb-input"
              type="search"
              placeholder="Search by name or email..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
          </div>

          {error && (
            <div className="nb-error-banner" role="alert">
              {error}
            </div>
          )}

          {loading ? (
            <p style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>
              SEARCHING USERS...
            </p>
          ) : users.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--muted)' }}>
              No users found matching "{query}".
            </p>
          ) : (
            <div className="nb-user-pick-list">
              {users.map((u) => (
                <button
                  key={u._id}
                  type="button"
                  className="nb-user-pick-item"
                  onClick={() => handlePick(u)}
                  disabled={startingId === u._id}
                >
                  <div className="nb-user-pick-meta">
                    <Avatar name={u.name} color={u.avatarColor} size={36} />
                    <div style={{ minWidth: 0 }}>
                      <div className="nb-user-pick-name">{u.name}</div>
                      <div className="nb-user-pick-email">{u.email}</div>
                    </div>
                  </div>
                  <span className="nb-badge">
                    <Search size={12} /> {startingId === u._id ? 'OPENING' : 'CHAT'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
