import { useEffect, useState } from 'react';
import {
  CONTENT_FORMATS, CONTENT_STAGES, CONTENT_PHASES, contentPhaseOf, contentFormatLabel,
  contentStatusLabel, contentStatusColorVar, fmtDateLong, fmtBytes, MAX_ATTACHMENT_BYTES,
  personColorVar, categoryColorVar, todayStr,
} from '../lib/format.js';
import { useData } from '../context/DataContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { IconChevronLeft, IconChevronRight } from './icons.jsx';
import { loadDraft, saveDraft, clearDraft } from '../lib/draft.js';
import { linkify } from '../lib/linkify.jsx';
import TaskComments from './TaskComments.jsx';

// rótulos específicos do estágio pra bloco de aprovação da fase de Mídia —
// cada um dos dois portões do fluxo (copy e design) tem seu próprio texto,
// já que "Aprovação do cliente" não fazia mais sentido (o fluxo real descrito
// pela Giulia é todo interno: copy > aprovação da Bruna > design > aprovação
// da Giulia/Bruna/Talita).
const APPROVAL_GATE_LABELS = {
  aprovacao_copy: 'Aprovação da copy',
  aprovacao_design: 'Aprovação do design',
};

export default function ContentModal({ task, onClose, initialDueDate }) {
  const {
    clients, assignableProfiles, selectedClientId, categories, platforms, editorialTags,
    createTask, updateTask, deleteTask, canWrite, addComment,
    listAttachments, uploadAttachment, deleteAttachment, getAttachmentUrl,
    listFeedback, submitContentReview,
  } = useData();
  const { user, profile } = useAuth();
  const toast = useToast();
  const editing = Boolean(task?.id);
  const readOnly = !canWrite;
  const allMode = selectedClientId === 'ALL';

  // rascunho local — sobrevive se o navegador descartar a aba em segundo
  // plano ou a sessão remontar a tela (ver lib/draft.js). Um rascunho pro
  // formulário de edição (admin/editor) e outro, separado, pro comentário de
  // ajuste que o cliente (viewer) escreve.
  const draftKey = 'content_' + (task?.id || 'new');
  const feedbackDraftKey = 'content_feedback_' + (task?.id || 'new');
  const [draft] = useState(() => (readOnly ? null : loadDraft(draftKey)));
  const [feedbackDraft] = useState(() => (readOnly ? loadDraft(feedbackDraftKey) : null));

  const [title, setTitle] = useState(draft?.title ?? task?.title ?? '');
  const [description, setDescription] = useState(draft?.description ?? task?.description ?? '');
  const [clientId, setClientId] = useState(draft?.clientId ?? task?.client_id ?? '');
  const [categoryId, setCategoryId] = useState(draft?.categoryId ?? task?.category_id ?? (categories.find((c) => c.name === 'Social Media')?.id || ''));
  const [editorialTagIds, setEditorialTagIds] = useState(draft?.editorialTagIds ?? task?.editorial_tag_ids ?? []);
  const [purpose, setPurpose] = useState(draft?.purpose ?? task?.purpose ?? '');
  const [assigneeId, setAssigneeId] = useState(draft?.assigneeId ?? task?.assignee_id ?? '');
  // initialDueDate: usado quando o conteúdo é criado clicando num dia do
  // calendário — pré-preenche a data de publicação com o dia clicado
  const [dueDate, setDueDate] = useState(draft?.dueDate ?? task?.due_date ?? initialDueDate ?? '');
  // prazo de entrega da arte, separado do due_date (que aqui é a data de
  // publicação) — podem ser dias diferentes, e hoje só existia um campo só
  const [designDueDate, setDesignDueDate] = useState(draft?.designDueDate ?? task?.design_due_date ?? '');
  const [direcionamento, setDirecionamento] = useState(draft?.direcionamento ?? task?.direcionamento ?? '');
  const [stage, setStage] = useState(draft?.stage ?? task?.stage ?? 'planejamento');
  const [priority, setPriority] = useState(draft?.priority ?? task?.priority ?? 'normal');
  const [contentFormat, setContentFormat] = useState(draft?.contentFormat ?? task?.content_format ?? 'post');
  const [artCopy, setArtCopy] = useState(draft?.artCopy ?? task?.art_copy ?? '');
  // carrossel tem mais de uma tela, cada uma com sua própria copy — por isso
  // é uma lista em vez de um texto único (ver art_copy_slides no banco).
  // Sempre pelo menos 1 item pra sempre ter um campo pra preencher.
  const [artCopySlides, setArtCopySlides] = useState(() => {
    const initial = draft?.artCopySlides ?? task?.art_copy_slides ?? [];
    return initial.length ? initial : [''];
  });
  const [caption, setCaption] = useState(draft?.caption ?? task?.caption ?? '');
  const [videoUrl, setVideoUrl] = useState(draft?.videoUrl ?? task?.video_url ?? '');
  const [platformIds, setPlatformIds] = useState(draft?.platformIds ?? task?.platform_ids ?? []);
  const [publishedAt, setPublishedAt] = useState(draft?.publishedAt ?? task?.published_at ?? '');
  const [saving, setSaving] = useState(false);

  // comentários escritos antes de o conteúdo existir de fato (ver TaskComments
  // "queuedMode") — ficam na fila e só são enviados de verdade quando a
  // criação é salva com sucesso, pra dar pra já @mencionar alguém aqui
  const [queuedComments, setQueuedComments] = useState(() => (!editing ? (draft?.comments ?? []) : []));

  function queueAddComment(message, mentions) {
    setQueuedComments((prev) => [...prev, {
      id: crypto.randomUUID(), message, mentions,
      author_id: user?.id, author_name: profile?.name || 'Você', author_avatar_url: profile?.avatar_url || null,
      created_at: new Date().toISOString(), pending: true,
    }]);
  }
  function queueRemoveComment(id) {
    setQueuedComments((prev) => prev.filter((c) => c.id !== id));
  }

  // qual das 2 abas (Design/Publicação) está aberta — abre direto na
  // fase correspondente ao estágio atual do conteúdo
  const [activeTab, setActiveTab] = useState(() => contentPhaseOf(stage));

  function togglePlatform(id) {
    setPlatformIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleEditorialTag(id) {
    setEditorialTagIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function updateCopySlide(idx, value) {
    setArtCopySlides((prev) => prev.map((v, i) => (i === idx ? value : v)));
  }
  function addCopySlide() {
    setArtCopySlides((prev) => [...prev, '']);
  }
  function removeCopySlide(idx) {
    setArtCopySlides((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  }

  const [attachments, setAttachments] = useState([]);
  const [attLoading, setAttLoading] = useState(editing);
  const [pendingFiles, setPendingFiles] = useState([]);
  const [uploadingNow, setUploadingNow] = useState(false);

  const [feedback, setFeedback] = useState([]);
  const [showAdjustBox, setShowAdjustBox] = useState(Boolean(feedbackDraft));
  const [adjustMessage, setAdjustMessage] = useState(feedbackDraft ?? '');
  const [reviewSaving, setReviewSaving] = useState(false);

  useEffect(() => {
    if (!editing) return;
    let cancelled = false;
    listAttachments(task.id).then(({ data }) => { if (!cancelled) { setAttachments(data); setAttLoading(false); } });
    listFeedback(task.id).then(({ data }) => { if (!cancelled) setFeedback(data); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, task?.id]);

  // avisa uma vez que recuperou algo que não tinha sido salvo
  useEffect(() => {
    if (draft || feedbackDraft) toast('Rascunho recuperado — o que você tinha digitado ainda está aqui.');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // salva o rascunho do formulário (admin/editor) localmente a cada mudança
  useEffect(() => {
    if (readOnly) return;
    const t = setTimeout(() => {
      saveDraft(draftKey, {
        title, description, clientId, categoryId, editorialTagIds, purpose, assigneeId, dueDate, designDueDate,
        direcionamento, stage, priority, contentFormat, artCopy, artCopySlides, caption, videoUrl, platformIds,
        publishedAt, comments: queuedComments,
      });
    }, 400);
    return () => clearTimeout(t);
  }, [readOnly, draftKey, title, description, clientId, categoryId, editorialTagIds, purpose, assigneeId, dueDate, designDueDate, direcionamento, stage, priority, contentFormat, artCopy, artCopySlides, caption, videoUrl, platformIds, publishedAt, queuedComments]);

  // salva o rascunho do comentário de ajuste (viewer) localmente a cada mudança
  useEffect(() => {
    if (!readOnly) return;
    const t = setTimeout(() => {
      if (adjustMessage.trim()) saveDraft(feedbackDraftKey, adjustMessage);
      else clearDraft(feedbackDraftKey);
    }, 400);
    return () => clearTimeout(t);
  }, [readOnly, feedbackDraftKey, adjustMessage]);

  function handleClose() {
    clearDraft(draftKey);
    clearDraft(feedbackDraftKey);
    onClose();
  }

  useEffect(() => {
    function onKey(e) { if (e.key === 'Escape') handleClose(); }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleFilesSelected(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const tooBig = files.filter((f) => f.size > MAX_ATTACHMENT_BYTES);
    const ok = files.filter((f) => f.size <= MAX_ATTACHMENT_BYTES);
    if (tooBig.length) {
      toast(`Arquivo${tooBig.length > 1 ? 's' : ''} muito grande (máx. 15MB): ${tooBig.map((f) => f.name).join(', ')}`);
    }
    if (!ok.length) return;
    if (editing) uploadNow(ok);
    else setPendingFiles((prev) => [...prev, ...ok]);
  }

  async function uploadNow(files) {
    setUploadingNow(true);
    let failCount = 0;
    for (const f of files) {
      const { data, error } = await uploadAttachment(task.client_id, task.id, f);
      if (error) failCount++;
      else setAttachments((prev) => [...prev, data]);
    }
    setUploadingNow(false);
    if (failCount) toast(`${failCount} arquivo${failCount > 1 ? 's' : ''} não subiu${failCount > 1 ? 'ram' : ''}.`);
  }

  function removePendingFile(idx) {
    setPendingFiles((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleRemoveAttachment(att) {
    const { error } = await deleteAttachment(att);
    if (error) { toast('Não foi possível remover: ' + error.message); return; }
    setAttachments((prev) => prev.filter((a) => a.id !== att.id));
    toast('Arte removida.');
  }

  const clientName = clients.find((c) => c.id === task?.client_id)?.name;
  const imageAttachments = attachments.filter((a) => (a.content_type || '').startsWith('image/'));

  async function handleSave() {
    if (!title.trim()) { toast('Dê um título para o conteúdo.'); return; }
    if (!editing && allMode && !clientId) { toast('Selecione o cliente desse conteúdo.'); return; }
    setSaving(true);
    const fields = {
      title: title.trim(),
      description: description.trim(),
      category_id: categoryId || null,
      editorial_tag_ids: editorialTagIds,
      purpose: purpose.trim(),
      assignee_id: assigneeId || null,
      due_date: dueDate || null,
      design_due_date: designDueDate || null,
      direcionamento: direcionamento.trim(),
      stage,
      priority,
      content_format: contentFormat,
      art_copy: contentFormat === 'carrossel' ? '' : artCopy.trim(),
      art_copy_slides: contentFormat === 'carrossel' ? artCopySlides.map((s) => s.trim()) : [],
      caption: caption.trim(),
      video_url: contentFormat === 'video' ? (videoUrl.trim() || null) : null,
      platform_ids: platformIds,
      published_at: publishedAt || null,
      ...(!editing && allMode ? { client_id: clientId } : {}),
    };
    const result = editing ? await updateTask(task.id, fields) : await createTask(fields);
    if (result.error) {
      setSaving(false);
      toast('Não foi possível salvar: ' + result.error.message);
      return;
    }
    if (!editing) {
      const newTaskId = result.data?.id;
      const newClientId = allMode ? clientId : selectedClientId;
      if (newTaskId) {
        if (queuedComments.length) {
          for (const c of queuedComments) {
            await addComment(newTaskId, c.message, c.mentions);
          }
        }
        if (pendingFiles.length) {
          let failCount = 0;
          for (const f of pendingFiles) {
            const { error: upErr } = await uploadAttachment(newClientId, newTaskId, f);
            if (upErr) failCount++;
          }
          if (failCount) toast(`Conteúdo criado, mas ${failCount} arquivo${failCount > 1 ? 's' : ''} não subiu${failCount > 1 ? 'ram' : ''}.`);
        }
      }
    }
    setSaving(false);
    handleClose();
  }

  async function handleDelete() {
    handleClose();
    const { error } = await deleteTask(task.id);
    if (error) { toast('Não foi possível excluir: ' + error.message); return; }
    toast('Conteúdo excluído.');
  }

  async function handleArchiveToggle() {
    const next = !task.archived;
    const { error } = await updateTask(task.id, { archived: next });
    if (error) { toast('Não foi possível ' + (next ? 'arquivar' : 'desarquivar') + ': ' + error.message); return; }
    toast(next ? 'Conteúdo arquivado.' : 'Conteúdo desarquivado.');
    handleClose();
  }

  async function handleApprove() {
    setReviewSaving(true);
    const { error } = await submitContentReview(task.id, 'approved');
    setReviewSaving(false);
    if (error) { toast('Não foi possível aprovar: ' + error.message); return; }
    toast('Aprovado!');
    handleClose();
  }

  async function handleRequestChanges() {
    if (!adjustMessage.trim()) { toast('Descreva o que precisa ajustar.'); return; }
    setReviewSaving(true);
    const { error } = await submitContentReview(task.id, 'changes_requested', adjustMessage.trim());
    setReviewSaving(false);
    if (error) { toast('Não foi possível enviar: ' + error.message); return; }
    toast('Pedido de ajuste enviado.');
    handleClose();
  }

  async function handleMarkPublished() {
    setReviewSaving(true);
    const { error } = await updateTask(task.id, { stage: 'publicado', published_at: publishedAt || todayStr() });
    setReviewSaving(false);
    if (error) { toast('Não foi possível marcar como publicado: ' + error.message); return; }
    toast('Conteúdo publicado!');
    handleClose();
  }

  const approvalGateLabel = APPROVAL_GATE_LABELS[stage];

  return (
    <div className="editor-panel">
      <div className="editor-panel-head">
        <button className="editor-back" onClick={handleClose} aria-label="Voltar"><IconChevronLeft /></button>
        <div className="editor-panel-head-titlewrap">
          <h2>{editing ? (readOnly ? 'Conteúdo' : 'Editar conteúdo') : 'Novo conteúdo'}</h2>
          {editing && !task.archived && (
            <span className="content-status-pill" style={{ background: contentStatusColorVar(stage) }}>
              {contentStatusLabel(stage)}
            </span>
          )}
        </div>
      </div>
      <div className="editor-panel-body">
        <div className="editor-panel-body-inner">
          {task?.archived && (
            <div className="callout-solicitacao" style={{ background: 'var(--surface-2)' }}>
              <strong style={{ color: 'var(--text-muted)' }}>Arquivado</strong>
              <p className="hint" style={{ marginTop: 0 }}>Esse conteúdo está arquivado — não aparece na aba Conteúdo. Desarquive pra voltar a mexer nele normalmente.</p>
            </div>
          )}

          <div className="field field-title">
            <input id="f-title" type="text" value={title} disabled={readOnly}
              placeholder="Ex.: Reel de bastidores — outubro" onChange={(e) => setTitle(e.target.value)} autoFocus={!editing} />
          </div>

          <div className="modal-cols-wrap with-comments">
            {/* esquerda: campos técnicos, sempre visíveis independente da aba */}
            <div className="modal-col-props">
              {editing && allMode && clientName && (
                <div className="field">
                  <label>Cliente</label>
                  <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>{clientName}</div>
                </div>
              )}
              {!editing && allMode && (
                <div className="field">
                  <label htmlFor="f-client">Cliente</label>
                  <select id="f-client" value={clientId} disabled={readOnly}
                    onChange={(e) => setClientId(e.target.value)}>
                    <option value="">Selecione o cliente…</option>
                    {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              )}
              <div className="field">
                <label htmlFor="f-category">Categoria</label>
                {readOnly ? (
                  <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                    {categories.find((c) => c.id === categoryId)?.name || 'Sem categoria'}
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    {categoryId && <span className="team-dot" style={{ background: categoryColorVar(categories.find((c) => c.id === categoryId)), flex: '0 0 auto' }} />}
                    <select id="f-category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                      <option value="">Sem categoria</option>
                      {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                )}
              </div>
              {(editorialTags.length > 0 || editorialTagIds.length > 0) && (
                <div className="field">
                  <label>Linha editorial</label>
                  {readOnly ? (
                    <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                      {editorialTagIds.length > 0
                        ? editorialTags.filter((t) => editorialTagIds.includes(t.id)).map((t) => t.name).join(', ')
                        : 'Nenhuma'}
                    </div>
                  ) : (
                    <div className="seg-group">
                      {editorialTags.map((t) => (
                        <SegButton key={t.id} active={editorialTagIds.includes(t.id)} onClick={() => toggleEditorialTag(t.id)}>
                          {t.name}
                        </SegButton>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {(platforms.length > 0 || platformIds.length > 0) && (
                <div className="field">
                  <label>Plataforma</label>
                  {readOnly ? (
                    <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                      {platformIds.length > 0
                        ? platforms.filter((p) => platformIds.includes(p.id)).map((p) => p.name).join(', ')
                        : 'Nenhuma'}
                    </div>
                  ) : (
                    <div className="seg-group">
                      {platforms.map((p) => (
                        <SegButton key={p.id} active={platformIds.includes(p.id)} onClick={() => togglePlatform(p.id)}>
                          {p.name}
                        </SegButton>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <div className="field">
                <label htmlFor="f-assignee">Responsável</label>
                {readOnly ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13.5, color: 'var(--text-secondary)' }}>
                    {assigneeId && <span className="team-dot" style={{ background: personColorVar(assignableProfiles.find((p) => p.id === assigneeId)), flex: '0 0 auto' }} />}
                    {assignableProfiles.find((p) => p.id === assigneeId)?.name || 'Sem responsável'}
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    {assigneeId && <span className="team-dot" style={{ background: personColorVar(assignableProfiles.find((p) => p.id === assigneeId)), flex: '0 0 auto' }} />}
                    <select id="f-assignee" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
                      <option value="">Sem responsável</option>
                      {assignableProfiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </div>
                )}
              </div>
              <div className="field">
                <label>Prioridade</label>
                {readOnly ? (
                  <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                    {{ baixa: 'Baixa', normal: 'Normal', alta: 'Alta' }[priority] || priority}
                  </div>
                ) : (
                  <div className="seg-group">
                    {[['baixa', 'Baixa'], ['normal', 'Normal'], ['alta', 'Alta']].map(([id, label]) => (
                      <SegButton key={id} active={priority === id} onClick={() => setPriority(id)}>
                        {label}
                      </SegButton>
                    ))}
                  </div>
                )}
              </div>
              <div className="field">
                <label htmlFor="f-due">Prazo (publicação)</label>
                {readOnly ? (
                  <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>{dueDate ? fmtDateLong(dueDate) : 'Sem prazo'}</div>
                ) : (
                  <input id="f-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                )}
              </div>
              <div className="field">
                <label htmlFor="f-design-due">Entrega do design</label>
                {readOnly ? (
                  designDueDate && <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>{fmtDateLong(designDueDate)}</div>
                ) : (
                  <input id="f-design-due" type="date" value={designDueDate} onChange={(e) => setDesignDueDate(e.target.value)} />
                )}
              </div>
            </div>

            {/* direita: Plano / Mídia / Publicação */}
            <div className="modal-col-main">
              {!readOnly && (
                <div className="field">
                  <label>Status</label>
                  <div className="seg-group">
                    {CONTENT_STAGES.map((s) => (
                      <SegButton key={s.id} active={stage === s.id} onClick={() => setStage(s.id)}>
                        {s.label}
                      </SegButton>
                    ))}
                  </div>
                </div>
              )}
              <div className="content-phase-tabs">
                {CONTENT_PHASES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`content-phase-tab${activeTab === p.id ? ' active' : ''}`}
                    onClick={() => setActiveTab(p.id)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {activeTab === 'midia' && (
                <>
                  {readOnly ? (
                    direcionamento && (
                      <div className="field">
                        <label>Direcionamento ao design</label>
                        <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>{linkify(direcionamento)}</div>
                      </div>
                    )
                  ) : (
                    <div className="field">
                      <label htmlFor="f-direcionamento">Direcionamento ao design</label>
                      <textarea id="f-direcionamento" value={direcionamento}
                        placeholder="Referência, briefing ou observação pro design…" onChange={(e) => setDirecionamento(e.target.value)} />
                    </div>
                  )}
                  <div className="field">
                    <label>Tipo de conteúdo</label>
                    {readOnly ? (
                      <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>{contentFormatLabel(contentFormat)}</div>
                    ) : (
                      <div className="seg-group">
                        {CONTENT_FORMATS.map((f) => (
                          <SegButton key={f.id} active={contentFormat === f.id} onClick={() => setContentFormat(f.id)}>
                            {f.label}
                          </SegButton>
                        ))}
                      </div>
                    )}
                  </div>

                  {contentFormat === 'video' ? (
                    readOnly ? (
                      videoUrl && (
                        <div className="field">
                          <label>Vídeo</label>
                          <a className="btn btn-ghost" style={{ display: 'inline-block' }} href={videoUrl} target="_blank" rel="noreferrer">
                            Abrir vídeo
                          </a>
                        </div>
                      )
                    ) : (
                      <div className="field">
                        <label htmlFor="f-video">Link do vídeo (Drive)</label>
                        <input id="f-video" type="url" value={videoUrl}
                          placeholder="https://drive.google.com/…" onChange={(e) => setVideoUrl(e.target.value)} />
                        {videoUrl && (
                          <a className="btn btn-ghost" style={{ marginTop: 8, display: 'inline-block' }} href={videoUrl} target="_blank" rel="noreferrer">
                            Abrir vídeo
                          </a>
                        )}
                      </div>
                    )
                  ) : (
                    <div className="field">
                      <label>Arte{contentFormat === 'carrossel' ? ' (carrossel)' : ''}</label>
                      {editing ? (
                        attLoading ? (
                          <div className="empty-mini">Carregando…</div>
                        ) : imageAttachments.length > 0 ? (
                          <ImageCarousel attachments={imageAttachments} getAttachmentUrl={getAttachmentUrl} />
                        ) : (
                          <div className="empty-mini">Nenhuma arte anexada ainda.</div>
                        )
                      ) : (
                        pendingFiles.length === 0 && <div className="empty-mini">Nenhuma arte anexada ainda.</div>
                      )}
                      {!readOnly && (
                        <div className="attachment-list" style={{ marginTop: 10 }}>
                          {editing && attachments.map((att) => (
                            <div className="attachment-item" key={att.id}>
                              <span className="attachment-name">{att.file_name}</span>
                              <span className="attachment-size">{fmtBytes(att.size_bytes)}</span>
                              <button type="button" className="attachment-remove" onClick={() => handleRemoveAttachment(att)} aria-label="Remover arte">&times;</button>
                            </div>
                          ))}
                          {!editing && pendingFiles.map((f, i) => (
                            <div className="attachment-item" key={i}>
                              <span className="attachment-name">{f.name}</span>
                              <span className="attachment-size">{fmtBytes(f.size)}</span>
                              <button type="button" className="attachment-remove" onClick={() => removePendingFile(i)} aria-label="Remover arte">&times;</button>
                            </div>
                          ))}
                          <label className={`btn btn-ghost attachment-add-btn${uploadingNow ? ' disabled' : ''}`}>
                            {uploadingNow ? 'Enviando…' : '+ Adicionar arte'}
                            <input type="file" accept="image/*" multiple disabled={uploadingNow} onChange={handleFilesSelected} style={{ display: 'none' }} />
                          </label>
                        </div>
                      )}
                    </div>
                  )}

                  {contentFormat === 'carrossel' ? (
                    <div className="field">
                      <label>Copy de cada tela{artCopySlides.length > 1 ? ` (${artCopySlides.length})` : ''}</label>
                      {readOnly ? (
                        artCopySlides.some((s) => s?.trim()) ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            {artCopySlides.map((s, i) => (
                              <div key={i}>
                                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600, marginBottom: 2 }}>Tela {i + 1}</div>
                                <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>{s?.trim() ? linkify(s.trim()) : '—'}</div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="empty-mini">Nenhuma copy definida ainda.</div>
                        )
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {artCopySlides.map((s, i) => (
                            <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                              <div style={{ flex: 1 }}>
                                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600, marginBottom: 2 }}>Tela {i + 1}</div>
                                <textarea value={s} placeholder={`Texto da tela ${i + 1}…`} onChange={(e) => updateCopySlide(i, e.target.value)} />
                              </div>
                              {artCopySlides.length > 1 && (
                                <button type="button" className="attachment-remove" style={{ marginTop: 20 }}
                                  onClick={() => removeCopySlide(i)} aria-label={`Remover tela ${i + 1}`}>&times;</button>
                              )}
                            </div>
                          ))}
                          <button type="button" className="btn btn-ghost" style={{ alignSelf: 'flex-start' }} onClick={addCopySlide}>
                            + Adicionar tela
                          </button>
                        </div>
                      )}
                    </div>
                  ) : readOnly ? (
                    artCopy && (
                      <div className="field">
                        <label>Copy da arte</label>
                        <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>{linkify(artCopy)}</div>
                      </div>
                    )
                  ) : (
                    <div className="field">
                      <label htmlFor="f-artcopy">Copy da arte</label>
                      <textarea id="f-artcopy" value={artCopy}
                        placeholder="Texto que vai dentro da arte…" onChange={(e) => setArtCopy(e.target.value)} />
                    </div>
                  )}

                  {editing && feedback.length > 0 && (
                    <div className="field">
                      <label>Histórico de aprovação</label>
                      <div className="feedback-list">
                        {feedback.map((f) => (
                          <div className={`feedback-item ${f.action}`} key={f.id}>
                            <div className="feedback-head">
                              <strong>{f.author_name || 'Alguém'}</strong>
                              <span>{f.action === 'approved' ? 'aprovou' : 'pediu ajuste'} · {fmtDateLong(f.created_at)}</span>
                            </div>
                            {f.message && <p>{f.message}</p>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {editing && !task.archived && approvalGateLabel && (
                    <div className="field approval-actions">
                      <label>{approvalGateLabel}</label>
                      {!showAdjustBox ? (
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button className="btn btn-primary" onClick={handleApprove} disabled={reviewSaving}>Aprovar</button>
                          <button className="btn btn-ghost" onClick={() => setShowAdjustBox(true)} disabled={reviewSaving}>Pedir ajuste</button>
                        </div>
                      ) : (
                        <div>
                          <textarea
                            value={adjustMessage}
                            onChange={(e) => setAdjustMessage(e.target.value)}
                            placeholder="O que precisa ajustar?"
                            autoFocus
                          />
                          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                            <button className="btn btn-ghost" onClick={() => { setShowAdjustBox(false); setAdjustMessage(''); clearDraft(feedbackDraftKey); }} disabled={reviewSaving}>
                              Cancelar
                            </button>
                            <button className="btn btn-primary" onClick={handleRequestChanges} disabled={reviewSaving || !adjustMessage.trim()}>
                              Enviar pedido de ajuste
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              {activeTab === 'publicacao' && (
                <>
                  {readOnly ? (
                    caption && (
                      <div className="field">
                        <label>Legenda</label>
                        <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>{linkify(caption)}</div>
                      </div>
                    )
                  ) : (
                    <div className="field">
                      <label htmlFor="f-caption">Legenda</label>
                      <textarea id="f-caption" value={caption} style={{ minHeight: 160 }}
                        placeholder="Legenda do post…" onChange={(e) => setCaption(e.target.value)} />
                    </div>
                  )}

                  {readOnly ? (
                    description && (
                      <div className="field">
                        <label>Notas internas</label>
                        <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>{linkify(description)}</div>
                      </div>
                    )
                  ) : (
                    <div className="field">
                      <label htmlFor="f-desc">Notas internas</label>
                      <textarea id="f-desc" value={description}
                        placeholder="Contexto, links, observações…" onChange={(e) => setDescription(e.target.value)} />
                    </div>
                  )}

                  {editing && !task.archived && !readOnly && stage === 'agendado' && (
                    <div className="field approval-actions">
                      <label>Publicação</label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <input type="date" value={publishedAt || todayStr()} onChange={(e) => setPublishedAt(e.target.value)} />
                        <button className="btn btn-primary" onClick={handleMarkPublished} disabled={reviewSaving}>
                          Marcar como publicado
                        </button>
                      </div>
                    </div>
                  )}

                  {stage === 'publicado' && (
                    <div className="field">
                      <label htmlFor="f-published">Data real de publicação</label>
                      {readOnly ? (
                        <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>{publishedAt ? fmtDateLong(publishedAt) : 'Não informada'}</div>
                      ) : (
                        <input id="f-published" type="date" value={publishedAt} onChange={(e) => setPublishedAt(e.target.value)} />
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* conversa do conteúdo — mesmo componente de @menção e autoria que já
                existe nas Demandas. Ao criar, o que for escrito fica numa fila
                e só é enviado de verdade quando salvar (ver TaskComments). */}
            <div className="modal-col-comments">
              {editing ? (
                <TaskComments taskId={task.id} />
              ) : (
                <TaskComments taskId={null} queuedComments={queuedComments} onQueueAdd={queueAddComment} onQueueRemove={queueRemoveComment} />
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="editor-panel-footer">
        {editing && !readOnly ? (
          <button className="btn btn-danger" onClick={handleDelete}>Excluir</button>
        ) : <span />}
        <div style={{ display: 'flex', gap: 8 }}>
          {editing && !readOnly && (stage === 'publicado' || task.archived) && (
            <button className="btn btn-ghost" onClick={handleArchiveToggle}>
              {task.archived ? 'Desarquivar' : 'Arquivar'}
            </button>
          )}
          <button className="btn btn-ghost" onClick={handleClose}>{readOnly ? 'Fechar' : 'Cancelar'}</button>
          {!readOnly && (
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
              {editing ? 'Salvar' : 'Criar conteúdo'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function ImageCarousel({ attachments, getAttachmentUrl }) {
  const [index, setIndex] = useState(0);
  const [url, setUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const safeIndex = Math.min(index, attachments.length - 1);
  const att = attachments[safeIndex];

  useEffect(() => {
    let cancelled = false;
    if (!att) return;
    setLoading(true);
    getAttachmentUrl(att).then((u) => { if (!cancelled) { setUrl(u); setLoading(false); } });
    return () => { cancelled = true; };
  }, [att, getAttachmentUrl]);

  if (!attachments.length) return null;

  return (
    <div className="image-carousel">
      <div className="image-carousel-viewport">
        {loading && <div className="empty-mini">Carregando…</div>}
        {!loading && url && <img src={url} alt={att?.file_name || ''} />}
        {attachments.length > 1 && (
          <>
            <button type="button" className="carousel-arrow left"
              onClick={() => setIndex((i) => (i - 1 + attachments.length) % attachments.length)} aria-label="Imagem anterior">
              <IconChevronLeft />
            </button>
            <button type="button" className="carousel-arrow right"
              onClick={() => setIndex((i) => (i + 1) % attachments.length)} aria-label="Próxima imagem">
              <IconChevronRight />
            </button>
          </>
        )}
      </div>
      {attachments.length > 1 && (
        <div className="carousel-dots">
          {attachments.map((a, i) => (
            <button type="button" key={a.id} className={`carousel-dot${i === safeIndex ? ' on' : ''}`}
              onClick={() => setIndex(i)} aria-label={`Ver imagem ${i + 1}`} />
          ))}
        </div>
      )}
    </div>
  );
}

function SegButton({ active, disabled, onClick, children }) {
  if (disabled) return <span className={`seg-btn${active ? ' on' : ''}`} style={{ cursor: 'default' }}>{children}</span>;
  return (
    <button type="button" className={`seg-btn${active ? ' on' : ''}`} onClick={onClick}>
      {children}
    </button>
  );
}
