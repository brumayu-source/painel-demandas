import { useState } from 'react';
import { useData } from '../context/DataContext.jsx';
import { useMentions } from '../context/MentionsContext.jsx';
import { personColorVar, initials, fmtDateLong } from '../lib/format.js';
import TaskModal from '../components/TaskModal.jsx';
import ContentModal from '../components/ContentModal.jsx';
import { IconAt } from '../components/icons.jsx';

function fmtWhen(iso) {
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const sameDay = d.toDateString() === new Date().toDateString();
  if (sameDay) return `hoje, ${hh}:${mm}`;
  return `${fmtDateLong(d)}, ${hh}:${mm}`;
}

// Todas as demandas/conteúdos (de qualquer cliente) em que alguém te
// @mencionou num comentário — funciona como uma caixa de entrada pessoal,
// cruzando clientes porque um @ pode vir de qualquer conversa. Cada menção
// fica marcada como não lida (ponto vermelho + texto em destaque) até você
// abrir aquele card específico — abrir a aba inteira não marca tudo de uma
// vez só. Ao abrir, já leva direto pro comentário que te citou, destacado
// dentro da conversa.
export default function MencoesView() {
  const { assignableProfiles } = useData();
  const { items, loading, markRead, isUnread, reload } = useMentions();
  const [openItem, setOpenItem] = useState(null);

  function openMention(c) {
    markRead(c.id);
    setOpenItem(c);
  }

  return (
    <div>
      <div className="banner">
        Aqui aparecem os comentários de qualquer demanda ou conteúdo — de qualquer cliente — em que alguém te marcou
        com @.
      </div>

      {loading && <div className="empty-mini">Carregando…</div>}

      {!loading && items.length === 0 && (
        <div className="empty-state">
          <span className="big"><IconAt /></span>
          <div>Nenhuma menção ainda.</div>
          <div style={{ fontSize: 12.5, marginTop: 6 }}>
            Quando alguém te marcar com @ num comentário, aparece aqui.
          </div>
        </div>
      )}

      {items.length > 0 && (
        <div className="request-list">
          {items.map((c) => {
            const authorProfile = assignableProfiles.find((p) => p.id === c.author_id);
            const unread = isUnread(c);
            return (
              <div
                key={c.id}
                className={`request-card clickable mention-card${unread ? ' unread' : ''}`}
                onClick={() => openMention(c)}
              >
                {authorProfile?.avatar_url ? (
                  <img className="avatar avatar-img" style={{ width: 28, height: 28, flex: '0 0 auto' }} src={authorProfile.avatar_url} alt="" />
                ) : (
                  <span className="avatar" style={{ width: 28, height: 28, fontSize: 11, background: personColorVar(c.author_id), color: '#fff', flex: '0 0 auto' }}>
                    {initials(c.author_name || '?')}
                  </span>
                )}
                <div className="mention-card-body">
                  <div className="mention-card-head">
                    <strong>{c.author_name || 'Alguém'}</strong>
                    <span className="comment-time">{fmtWhen(c.created_at)}</span>
                    {unread && <span className="mention-unread-dot" title="Não lida" />}
                  </div>
                  <div className="mention-card-text">{c.message}</div>
                  <div className="mention-card-meta">
                    <span className="client-pill">{c.task.title}</span>
                    {c.client && <span className="tname-sub">{c.client.name}</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {openItem && (
        openItem.task.content_format
          ? <ContentModal task={openItem.task} onClose={() => { setOpenItem(null); reload(); }} />
          : <TaskModal task={openItem.task} highlightCommentId={openItem.id} onClose={() => { setOpenItem(null); reload(); }} />
      )}
    </div>
  );
}
