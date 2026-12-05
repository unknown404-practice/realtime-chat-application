import { useEffect, useState } from 'react';
import { Trash2, X, AlertTriangle } from 'lucide-react';
import { getApiErrorMessage } from '../api/client.js';
import './Modal.css';

export function DeleteConversationModal({
  conversation,
  title,
  canDelete,
  initialMode = 'confirm',
  onClose,
  onConfirmDelete,
}) {
  const [step, setStep] = useState(initialMode);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const isGroup = conversation?.type === 'group';
  const entityLabel = isGroup ? 'GROUP' : 'CHAT';

  useEffect(() => {
    setStep(initialMode);
    setError('');
    setDeleting(false);
  }, [conversation?._id, initialMode]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && !deleting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deleting, onClose]);

  const handleDelete = async () => {
    if (deleting || !conversation?._id) return;
    setDeleting(true);
    setError('');
    try {
      await onConfirmDelete(conversation._id);
      onClose();
    } catch (err) {
      setError(getApiErrorMessage(err, `Failed to delete ${entityLabel.toLowerCase()}`));
      setDeleting(false);
    }
  };

  return (
    <div
      className="nb-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-conv-title"
      onClick={() => {
        if (!deleting) onClose();
      }}
    >
      <div className="nb-modal" onClick={(e) => e.stopPropagation()}>
        <div
          className="nb-modal__header"
          style={{
            background: step === 'confirm' ? 'var(--coral)' : 'var(--acid)',
          }}
        >
          <h2 id="delete-conv-title" className="nb-modal__title">
            {step === 'options' ? `${entityLabel} OPTIONS` : `DELETE ${entityLabel}?`}
          </h2>
          <button
            type="button"
            className="nb-btn"
            style={{ minHeight: 36, padding: '4px 10px' }}
            onClick={onClose}
            disabled={deleting}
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

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              padding: '10px 12px',
              border: 'var(--border)',
              background: 'var(--surface)',
            }}
          >
            <strong style={{ fontFamily: 'var(--font-display)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {title}
            </strong>
            <span className="nb-badge">{isGroup ? 'GROUP' : 'DIRECT CHAT'}</span>
          </div>

          {step === 'options' ? (
            <>
              {canDelete ? (
                <button
                  type="button"
                  className="nb-btn nb-btn--coral"
                  style={{ width: '100%' }}
                  onClick={() => setStep('confirm')}
                >
                  <Trash2 size={16} /> DELETE {entityLabel}
                </button>
              ) : (
                <div
                  style={{
                    padding: '10px 12px',
                    border: 'var(--border)',
                    background: 'var(--surface-alt)',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                  }}
                >
                  Only the group admin can delete this group.
                </div>
              )}

              <button
                type="button"
                className="nb-btn"
                style={{ width: '100%' }}
                onClick={onClose}
              >
                CANCEL
              </button>
            </>
          ) : (
            <>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                  padding: '10px 12px',
                  border: 'var(--border)',
                  background: 'var(--surface-alt)',
                  fontSize: '0.9rem',
                  lineHeight: 1.45,
                }}
              >
                <AlertTriangle size={20} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  This will permanently delete <strong>{title}</strong> and all messages for{' '}
                  {isGroup ? 'all group members' : 'both participants'}. This cannot be undone.
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <button
                  type="button"
                  className="nb-btn"
                  onClick={onClose}
                  disabled={deleting}
                >
                  CANCEL
                </button>
                <button
                  type="button"
                  className="nb-btn nb-btn--coral"
                  onClick={handleDelete}
                  disabled={deleting}
                >
                  <Trash2 size={16} /> {deleting ? 'DELETING...' : 'CONFIRM DELETE'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
