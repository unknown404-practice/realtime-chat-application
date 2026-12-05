import { useEffect, useState } from 'react';
import { X, Check, Shield } from 'lucide-react';
import { usersApi } from '../api/chatApi.js';
import { getApiErrorMessage } from '../api/client.js';
import { Avatar } from './Avatar.jsx';
import './Modal.css';

export function CreateGroupModal({ onClose, onCreateGroup }) {
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    usersApi
      .search(query.trim())
      .then((data) => {
        if (active) setUsers(data.users || []);
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Failed to load users'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query]);

  const toggleUser = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (name.trim().length < 2) {
      setError('Group name must be at least 2 characters.');
      return;
    }
    if (selectedIds.length < 1) {
      setError('Select at least 1 other member.');
      return;
    }
    setSubmitting(true);
    try {
      await onCreateGroup(name.trim(), selectedIds);
      onClose();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to create group'));
      setSubmitting(false);
    }
  };

  return (
    <div className="nb-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="group-modal-title">
      <div className="nb-modal">
        <div className="nb-modal__header">
          <h2 id="group-modal-title" className="nb-modal__title">
            NEW GROUP CHAT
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

        <form className="nb-modal__body" onSubmit={handleSubmit}>
          {error && (
            <div className="nb-error-banner" role="alert">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="group-name-input" style={{ display: 'block', fontWeight: 700, marginBottom: 6 }}>
              Group Name
            </label>
            <input
              id="group-name-input"
              className="nb-input"
              type="text"
              placeholder="Design Squad"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              required
            />
          </div>

          <div>
            <label htmlFor="group-member-search" style={{ display: 'block', fontWeight: 700, marginBottom: 6 }}>
              Select Members ({selectedIds.length} selected)
            </label>
            <input
              id="group-member-search"
              className="nb-input"
              type="search"
              placeholder="Filter users..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          {loading ? (
            <p style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>LOADING...</p>
          ) : (
            <div className="nb-user-pick-list">
              {users.map((u) => {
                const selected = selectedIds.includes(u._id);
                return (
                  <button
                    key={u._id}
                    type="button"
                    className={`nb-user-pick-item ${selected ? 'nb-user-pick-item--selected' : ''}`}
                    onClick={() => toggleUser(u._id)}
                    aria-pressed={selected}
                  >
                    <div className="nb-user-pick-meta">
                      <Avatar name={u.name} color={u.avatarColor} size={32} />
                      <div style={{ minWidth: 0 }}>
                        <div className="nb-user-pick-name">{u.name}</div>
                        <div className="nb-user-pick-email">{u.email}</div>
                      </div>
                    </div>
                    {selected && (
                      <span className="nb-badge" style={{ background: 'var(--surface)' }}>
                        <Check size={12} /> ADDED
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <button type="submit" className="nb-btn nb-btn--cobalt" disabled={submitting}>
            {submitting ? 'CREATING GROUP...' : 'CREATE GROUP'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function GroupInfoModal({ conversation, currentUserId, onClose, onAddMembers }) {
  const isAdmin = String(conversation.admin?._id || conversation.admin) === String(currentUserId);
  const [candidates, setCandidates] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!isAdmin) return;
    const existingSet = new Set((conversation.members || []).map((m) => String(m._id)));
    usersApi
      .search('')
      .then((data) => {
        setCandidates((data.users || []).filter((u) => !existingSet.has(String(u._id))));
      })
      .catch(() => {});
  }, [isAdmin, conversation.members]);

  const handleAdd = async () => {
    if (selectedIds.length === 0) return;
    setSubmitting(true);
    setError('');
    try {
      await onAddMembers(conversation._id, selectedIds);
      setSelectedIds([]);
      onClose();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to add members'));
      setSubmitting(false);
    }
  };

  return (
    <div className="nb-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="group-info-title">
      <div className="nb-modal">
        <div className="nb-modal__header">
          <h2 id="group-info-title" className="nb-modal__title">
            {conversation.name || 'GROUP INFO'}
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
          {error && (
            <div className="nb-error-banner" role="alert">
              {error}
            </div>
          )}

          <div>
            <strong style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>
              MEMBERS ({conversation.members?.length || 0})
            </strong>
            <div className="nb-user-pick-list" style={{ marginTop: 8 }}>
              {(conversation.members || []).map((m) => {
                const memberIsAdmin =
                  String(conversation.admin?._id || conversation.admin) === String(m._id);
                return (
                  <div key={m._id} className="nb-user-pick-item" style={{ cursor: 'default' }}>
                    <div className="nb-user-pick-meta">
                      <Avatar name={m.name} color={m.avatarColor} size={32} />
                      <div style={{ minWidth: 0 }}>
                        <div className="nb-user-pick-name">{m.name}</div>
                        <div className="nb-user-pick-email">{m.email}</div>
                      </div>
                    </div>
                    {memberIsAdmin && (
                      <span className="nb-badge">
                        <Shield size={12} /> ADMIN
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {isAdmin && candidates.length > 0 && (
            <div style={{ borderTop: 'var(--border)', paddingTop: 12 }}>
              <strong style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>
                ADD MEMBERS (ADMIN ONLY)
              </strong>
              <div className="nb-user-pick-list" style={{ marginTop: 8, marginBottom: 10 }}>
                {candidates.map((u) => {
                  const selected = selectedIds.includes(u._id);
                  return (
                    <button
                      key={u._id}
                      type="button"
                      className={`nb-user-pick-item ${selected ? 'nb-user-pick-item--selected' : ''}`}
                      onClick={() =>
                        setSelectedIds((prev) =>
                          prev.includes(u._id) ? prev.filter((x) => x !== u._id) : [...prev, u._id]
                        )
                      }
                    >
                      <div className="nb-user-pick-meta">
                        <Avatar name={u.name} color={u.avatarColor} size={30} />
                        <span className="nb-user-pick-name">{u.name}</span>
                      </div>
                      {selected && <Check size={16} />}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                className="nb-btn nb-btn--cobalt"
                style={{ width: '100%' }}
                disabled={selectedIds.length === 0 || submitting}
                onClick={handleAdd}
              >
                {submitting ? 'ADDING...' : `ADD SELECTED (${selectedIds.length})`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
