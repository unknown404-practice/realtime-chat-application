import { useEffect, useState } from 'react';
import { Check, Shield, UserMinus, LogOut, Pencil } from 'lucide-react';
import { usersApi } from '../api/chatApi.js';
import { getApiErrorMessage } from '../api/client.js';
import { Avatar } from './Avatar.jsx';
import { Modal } from './Modal.jsx';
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
    let active = true;
    setLoading(true);
    setError('');
    const timer = setTimeout(() => {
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
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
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
    <Modal title="NEW GROUP CHAT" titleId="group-modal-title" onClose={onClose}>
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
    </Modal>
  );
}

export function GroupInfoModal({
  conversation,
  currentUserId,
  onClose,
  onAddMembers,
  onRenameGroup,
  onRemoveMember,
}) {
  const isAdmin = String(conversation.admin?._id || conversation.admin) === String(currentUserId);
  const [groupName, setGroupName] = useState(conversation.name || '');
  const [query, setQuery] = useState('');
  const [candidates, setCandidates] = useState([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setGroupName(conversation.name || '');
  }, [conversation.name]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    const existingSet = new Set((conversation.members || []).map((m) => String(m._id)));
    setLoadingCandidates(true);
    const timer = setTimeout(() => {
      usersApi
        .search(query.trim())
        .then((data) => {
          if (active) {
            setCandidates((data.users || []).filter((u) => !existingSet.has(String(u._id))));
          }
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoadingCandidates(false);
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isAdmin, conversation.members, query]);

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

  const handleRename = async (e) => {
    e.preventDefault();
    if (!onRenameGroup) return;
    const trimmed = groupName.trim();
    if (trimmed.length < 2) {
      setError('Group name must be at least 2 characters.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await onRenameGroup(conversation._id, trimmed);
      setSubmitting(false);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to rename group'));
      setSubmitting(false);
    }
  };

  const handleRemove = async (targetUserId) => {
    if (!onRemoveMember) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await onRemoveMember(conversation._id, targetUserId);
      setSubmitting(false);
      if (res?.deleted || String(targetUserId) === String(currentUserId)) {
        onClose();
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to update membership'));
      setSubmitting(false);
    }
  };

  return (
    <Modal title={conversation.name || 'GROUP INFO'} titleId="group-info-title" onClose={onClose}>
      <div className="nb-modal__body">
        {error && (
          <div className="nb-error-banner" role="alert">
            {error}
          </div>
        )}

        {isAdmin && onRenameGroup && (
          <form onSubmit={handleRename} style={{ display: 'flex', gap: 8 }}>
            <label htmlFor="rename-group-input" className="sr-only">
              Rename group
            </label>
            <input
              id="rename-group-input"
              className="nb-input"
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              maxLength={80}
              disabled={submitting}
            />
            <button
              type="submit"
              className="nb-btn nb-btn--acid"
              disabled={submitting || groupName.trim() === (conversation.name || '')}
              aria-label="Rename group"
            >
              <Pencil size={15} /> SAVE
            </button>
          </form>
        )}

        <div>
          <strong style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>
            MEMBERS ({conversation.members?.length || 0})
          </strong>
          <div className="nb-user-pick-list" style={{ marginTop: 8 }}>
            {(conversation.members || []).map((m) => {
              const memberIsAdmin =
                String(conversation.admin?._id || conversation.admin) === String(m._id);
              const isSelf = String(m._id) === String(currentUserId);
              return (
                <div key={m._id} className="nb-user-pick-item" style={{ cursor: 'default' }}>
                  <div className="nb-user-pick-meta">
                    <Avatar name={m.name} color={m.avatarColor} size={32} />
                    <div style={{ minWidth: 0 }}>
                      <div className="nb-user-pick-name">{m.name}</div>
                      <div className="nb-user-pick-email">{m.email}</div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {memberIsAdmin && (
                      <span className="nb-badge">
                        <Shield size={12} /> ADMIN
                      </span>
                    )}
                    {isAdmin && !isSelf && onRemoveMember && (
                      <button
                        type="button"
                        className="nb-btn nb-btn--coral"
                        style={{ minHeight: 32, padding: '4px 8px' }}
                        onClick={() => handleRemove(m._id)}
                        disabled={submitting}
                        aria-label={`Remove ${m.name}`}
                        title={`Remove ${m.name}`}
                      >
                        <UserMinus size={14} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {isAdmin && (
          <div style={{ borderTop: 'var(--border)', paddingTop: 12 }}>
            <strong style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>
              ADD MEMBERS (ADMIN ONLY)
            </strong>
            <input
              className="nb-input"
              type="search"
              placeholder="Search users to add..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{ marginTop: 8 }}
              aria-label="Search users to add"
            />
            {loadingCandidates ? (
              <p style={{ margin: '8px 0', fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>
                SEARCHING...
              </p>
            ) : candidates.length === 0 ? (
              <p style={{ margin: '8px 0', color: 'var(--muted)', fontSize: '0.85rem' }}>
                No matching users available to add.
              </p>
            ) : (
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
            )}
            <button
              type="button"
              className="nb-btn nb-btn--cobalt"
              style={{ width: '100%', marginTop: 8 }}
              disabled={selectedIds.length === 0 || submitting}
              onClick={handleAdd}
            >
              {submitting ? 'ADDING...' : `ADD SELECTED (${selectedIds.length})`}
            </button>
          </div>
        )}

        {onRemoveMember && (
          <div style={{ borderTop: 'var(--border)', paddingTop: 12 }}>
            <button
              type="button"
              className="nb-btn nb-btn--coral"
              style={{ width: '100%' }}
              disabled={submitting}
              onClick={() => handleRemove(currentUserId)}
            >
              <LogOut size={16} /> LEAVE GROUP
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
