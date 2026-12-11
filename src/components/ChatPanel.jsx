import { useEffect, useRef, useState } from 'react';
import { useMessages } from '../context/MessagesContext.jsx';
import { useData } from '../context/DataContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { usePresence } from '../context/PresenceContext.jsx';
import { initials, personColorVar } from '../lib/format.js';
import { IconClose } from './icons.jsx';

function fmtTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

// Janelinha de conversa 1:1, estilo Slack/Messenger — fixa no canto inferior
// direito, por cima de qualquer tela do painel. Some quando não há conversa
// ativa (closeChat ou nunca aberta).
export default function ChatPanel() {
  const { activeConversationId, activeOtherId, messages, sending, closeChat, sendMessage } = useMessages();
  const { assignableProfiles } = useData();
  const { user } = useAuth();
  const { isOnline } = usePresence();
  const [draft, setDraft] = useState('');
  const bodyRef = useRef(null);

  const other = assignableProfiles.find((p) => p.id === activeOtherId);

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
  }, [messages, activeConversationId]);

  if (!activeConversationId) return null;

  async function handleSend() {
    const text = draft;
    if (!text.trim()) return;
    setDraft('');
    await sendMessage(text);
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  return (
    <div className="chat-panel">
      <div className="chat-panel-head">
        <span className="avatar-wrap">
          {other?.avatar_url ? (
            <img className="avatar avatar-img" src={other.avatar_url} alt="" />
          ) : (
            <span className="avatar" style={{ background: personColorVar(other), color: '#fff' }}>
              {initials(other?.name)}
            </span>
          )}
          {isOnline(activeOtherId) && <span className="presence-dot presence-dot-sm" />}
        </span>
        <span className="chat-panel-name">{other?.name || 'Conversa'}</span>
        <button className="chat-panel-close" onClick={closeChat} aria-label="Fechar conversa">
          <IconClose />
        </button>
      </div>
      <div className="chat-panel-body" ref={bodyRef}>
        {messages.length === 0 && <div className="empty-mini" style={{ padding: '10px 4px' }}>Nenhuma mensagem ainda. Diga oi!</div>}
        {messages.map((m) => (
          <div key={m.id} className={`chat-bubble-row${m.sender_id === user?.id ? ' mine' : ''}`}>
            <div className="chat-bubble">
              <div className="chat-bubble-text">{m.content}</div>
              <div className="chat-bubble-time">{fmtTime(m.created_at)}</div>
            </div>
          </div>
        ))}
      </div>
      <div className="chat-panel-compose">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Escreva uma mensagem…"
          disabled={sending}
        />
        <button className="btn btn-primary" onClick={handleSend} disabled={sending || !draft.trim()}>Enviar</button>
      </div>
    </div>
  );
}
