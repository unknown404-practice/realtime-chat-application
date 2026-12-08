import { useEffect, useState } from 'react';
import { useChat } from '../context/ChatContext.jsx';
import { ConversationList } from '../components/ConversationList.jsx';
import { ChatWindow } from '../components/ChatWindow.jsx';
import { UserSearchModal } from '../components/UserSearchModal.jsx';
import { CreateGroupModal } from '../components/GroupModal.jsx';
import './ChatShell.css';

export function ChatShell() {
  const { activeConversationId, startDirectChat, createGroup } = useChat();
  const [showSearch, setShowSearch] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowSearch((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <main className={`chat-shell ${activeConversationId ? 'chat-shell--has-active' : ''}`}>
      <div className="chat-shell__sidebar">
        <ConversationList
          onOpenSearch={() => setShowSearch(true)}
          onOpenCreateGroup={() => setShowCreateGroup(true)}
        />
      </div>

      <div className="chat-shell__main">
        <ChatWindow />
      </div>

      {showSearch && (
        <UserSearchModal
          onClose={() => setShowSearch(false)}
          onSelectUser={startDirectChat}
        />
      )}

      {showCreateGroup && (
        <CreateGroupModal
          onClose={() => setShowCreateGroup(false)}
          onCreateGroup={createGroup}
        />
      )}
    </main>
  );
}
