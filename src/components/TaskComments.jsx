import { useEffect, useMemo, useRef, useState } from 'react';
import { useData } from '../context/DataContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { personColorVar, initials, fmtDateLong } from '../lib/format.js';
import { linkify } from '../lib/linkify.jsx';

function fmtCommentTime(iso) {
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const sameDay = d.toDateString() === new Date().toDateString();
  if (sameDay) return `hoje, ${hh}:${mm}`;
  return `${fmtDateLong(d)}, ${hh}:${mm}`;
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// acha o "@parcial" (se tiver) logo antes do cursor, pra abrir o autocomplete
function activeMentionQuery(text, caret) {
  const uptoCaret = text.slice(0, caret);
  const m = uptoCaret.match(/(?:^|\s)@([^\s@]*)$/);
  return m ? m[1] : null;
}

// extrai os ids de quem foi @mencionado no texto final — cobre tanto quem
// escolheu pelo autocomplete quanto quem só digitou "@Nome" na mão
function parseMentionIds(text, profiles) {
  const ids = new Set();
  profiles.forEach((p) => {
    const re = new RegExp('(?:^|\\s)@' + escapeRe(p.name) + '(?=\\s|$)');
    if (re.test(text)) ids.add(p.id);
  });
  return [...ids];
}

// destaca "@Nome" dentro do texto do comentário, pra quem foi mencionado
// bater o olho rápido
function renderMessage(message, profiles) {
  if (!profiles.length) return linkify(message);
  const names = [...profiles.map((p) => p.name)].sort((a, b) => b.length - a.length);
  if (!names.length) return linkify(message);
  const re = new RegExp('(@(?:' + names.map(escapeRe).join('|') + ')(?=\\s|$))', 'g');
  const tagSet = new Set(names.map((n) => '@' + n));
  return message.split(re).map((part, i) => (tagSet.has(part) ? <span className="mention-tag" key={i}>{part}</span> : <span key={i}>{linkify(part)}</span>));
}

// Conversa no card — comentários de qualquer pessoa com acesso à demanda
// (inclusive viewer/cliente), igual o histórico de aprovação do Conteúdo,
// mas disponível pra qualquer demanda, não só social media. Digitar "@"
// abre um autocomplete pra marcar alguém (vira entrada em "Menções").
// highlightCommentId: quando o card foi aberto a partir de "Menções", já
// rola e destaca o comentário específico que te citou, em vez de deixar
// você procurar na conversa inteira.
// queuedMode (onQueueAdd presente): a demanda/conteúdo ainda não existe no
// banco, então não tem onde postar comentário de verdade ainda. A composição
// (incluindo o autocomplete de @menção) funciona igual, mas "Enviar" só
// guarda o comentário numa fila local (dona é a tela que criou, via
// queuedComments/onQueueAdd/onQueueRemove) — ela mesma envia tudo de uma vez
// assim que a criação é salva com sucesso.
export default function TaskComments({ taskId, highlightCommentId, queuedComments, onQueueAdd, onQueueRemove }) {
  const { listComments, addComment, deleteComment, assignableProfiles } = useData();
  const { user } = useAuth();
  const toast = useToast();
  const queuedMode = typeof onQueueAdd === 'function';
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(!queuedMode);
  const [text, setText] = useState('');
  const [posting, setPosting] = useState(false);
  const [mentionQuery, setMentionQuery] = useState(null);
  const [highlightActive, setHighlightActive] = useState(Boolean(highlightCommentId));
  const textareaRef = useRef(null);
  const commentRefs = useRef({});
  const displayList = queuedMode ? (queuedComments || []) : comments;

  useEffect(() => {
    if (queuedMode) return;
    let cancelled = false;
    setLoading(true);
    listComments(taskId).then(({ data }) => { if (!cancelled) { setComments(data); setLoading(false); } });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId, queuedMode]);

  useEffect(() => {
    if (!highlightCommentId || loading) return;
    const el = commentRefs.current[highlightCommentId];
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const t = setTimeout(() => setHighlightActive(false), 2600);
    return () => clearTimeout(t);
  }, [highlightCommentId, loading]);

  const mentionMatches = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return assignableProfiles.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 6);
  }, [mentionQuery, assignableProfiles]);

  function handleTextChange(e) {
    const val = e.target.value;
    setText(val);
    const caret = e.target.selectionStart ?? val.length;
    setMentionQuery(activeMentionQuery(val, caret));
  }

  function pickMention(p) {
    const el = textareaRef.current;
    const caret = el ? el.selectionStart ?? text.length : text.length;
    const uptoCaret = text.slice(0, caret);
    const replaced = uptoCaret.replace(/@([^\s@]*)$/, `@${p.name} `);
    const next = replaced + text.slice(caret);
    setText(next);
    setMentionQuery(null);
    requestAnimationFrame(() => el?.focus());
  }

  async function submit() {
    const msg = text.trim();
    if (!msg) return;
    const mentions = parseMentionIds(msg, assignableProfiles);
    if (queuedMode) {
      onQueueAdd(msg, mentions);
      setText('');
      setMentionQuery(null);
      return;
    }
    setPosting(true);
    const { data, error } = await addComment(taskId, msg, mentions);
    setPosting(false);
    if (error) { toast('Não foi possível comentar: ' + error.message); return; }
    setComments((prev) => [...prev, data]);
    setText('');
    setMentionQuery(null);
  }

  async function handleDelete(id) {
    if (queuedMode) { onQueueRemove(id); return; }
    setComments((prev) => prev.filter((c) => c.id !== id));
    const { error } = await deleteComment(id);
    if (error) toast('Não foi possível apagar o comentário: ' + error.message);
  }

  function onKeyDown(e) {
    if (e.key === 'Escape' && mentionQuery !== null) { setMentionQuery(null); return; }
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit(); }
  }

  return (
    <div className="comments-section">
      <label>Comentários</label>
      <div className="comment-list">
        {loading && <div className="empty-mini">Carregando…</div>}
        {!loading && displayList.length === 0 && (
          <div className="empty-mini">
            {queuedMode ? 'Nada ainda — o que você escrever aqui é enviado assim que salvar.' : 'Nenhum comentário ainda — comece a conversa.'}
          </div>
        )}
        {!loading && displayList.map((c) => {
          const authorProfile = assignableProfiles.find((p) => p.id === c.author_id);
          const avatarUrl = c.author_avatar_url ?? authorProfile?.avatar_url;
          const authorName = c.author_name || authorProfile?.name || 'Alguém';
          const highlighted = highlightActive && c.id === highlightCommentId;
          return (
            <div
              className={`comment-item${highlighted ? ' highlighted' : ''}`}
              key={c.id}
              ref={(el) => { commentRefs.current[c.id] = el; }}
            >
              {avatarUrl ? (
                <img className="avatar avatar-img" style={{ width: 24, height: 24 }} src={avatarUrl} alt="" />
              ) : (
                <span className="avatar" style={{ width: 24, height: 24, fontSize: 10.5, background: personColorVar(c.author_id), color: '#fff' }}>
                  {initials(authorName)}
                </span>
              )}
              <div className="comment-body">
                <div className="comment-head">
                  <span className="comment-author">{authorName}</span>
                  {c.pending ? (
                    <span className="comment-pending-badge">Pendente</span>
                  ) : (
                    <span className="comment-time">{fmtCommentTime(c.created_at)}</span>
                  )}
                  {(c.pending || c.author_id === user?.id) && (
                    <button type="button" className="comment-delete" onClick={() => handleDelete(c.id)} aria-label="Apagar comentário">&times;</button>
                  )}
                </div>
                <div className="comment-text">{renderMessage(c.message, assignableProfiles)}</div>
              </div>
            </div>
          );
        })}
      </div>
      <div className="comment-compose">
        <div className="comment-input-wrap">
          <textarea
            ref={textareaRef}
            placeholder="Escreva um comentário… use @ pra marcar alguém"
            value={text}
            onChange={handleTextChange}
            onKeyDown={onKeyDown}
            onBlur={() => setTimeout(() => setMentionQuery(null), 120)}
          />
          {mentionQuery !== null && mentionMatches.length > 0 && (
            <div className="mention-popover">
              {mentionMatches.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  className="mention-popover-item"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pickMention(p)}
                >
                  {p.avatar_url ? (
                    <img className="avatar avatar-img" style={{ width: 18, height: 18 }} src={p.avatar_url} alt="" />
                  ) : (
                    <span className="avatar" style={{ width: 18, height: 18, fontSize: 8, background: personColorVar(p), color: '#fff' }}>
                      {initials(p.name)}
                    </span>
                  )}
                  {p.name}
                </button>
              ))}
            </div>
          )}
        </div>
        <button type="button" className="btn btn-primary" onClick={submit} disabled={!text.trim() || posting}>
          {queuedMode ? 'Adicionar' : (posting ? 'Enviando…' : 'Enviar')}
        </button>
      </div>
    </div>
  );
}
