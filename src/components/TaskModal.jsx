import { useEffect, useState } from 'react';
import { STAGES, stageLabel, stageColorVar, fmtDateLong, fmtBytes, MAX_ATTACHMENT_BYTES, personColorVar, categoryColorVar } from '../lib/format.js';
import { linkify } from '../lib/linkify.jsx';
import { useData } from '../context/DataContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { loadDraft, saveDraft, clearDraft } from '../lib/draft.js';
import { IconChevronLeft } from './icons.jsx';
import TaskComments from './TaskComments.jsx';

export default function TaskModal({ task, onClose, highlightCommentId }) {
  const {
    clients, assignableProfiles, selectedClientId, categories, teams,
    createTask, updateTask, deleteTask, canWrite, addComment,
    listAttachments, uploadAttachment, deleteAttachment, downloadAttachment,
    listFeedback, submitContentReview,
  } = useData();
  const { user, profile } = useAuth();
  const toast = useToast();
  const editing = Boolean(task?.id);
  const readOnly = !canWrite;
  const isSolicitacao = task?.stage === 'solicitado';
  const allMode = selectedClientId === 'ALL';
  // viewer só pode anexar na própria solicitação, enquanto ainda não foi triada
  const canAttach = !readOnly || isSolicitacao;

  // rascunho local — sobrevive se o navegador descartar a aba em segundo
  // plano ou a sessão remontar a tela (ver lib/draft.js)
  const draftKey = 'task_' + (task?.id || 'new');
  const [draft] = useState(() => (readOnly ? null : loadDraft(draftKey)));

  const [title, setTitle] = useState(draft?.title ?? task?.title ?? '');
  const [description, setDescription] = useState(draft?.description ?? task?.description ?? '');
  const [clientId, setClientId] = useState(draft?.clientId ?? task?.client_id ?? '');
  const [categoryId, setCategoryId] = useState(draft?.categoryId ?? task?.category_id ?? '');
  const [teamId, setTeamId] = useState(draft?.teamId ?? task?.team_id ?? '');
  const [assigneeId, setAssigneeId] = useState(draft?.assigneeId ?? task?.assignee_id ?? '');
  const [requesterName, setRequesterName] = useState(draft?.requesterName ?? task?.requester_name ?? '');
  const [dueDate, setDueDate] = useState(draft?.dueDate ?? task?.due_date ?? '');
  const [designDueDate, setDesignDueDate] = useState(draft?.designDueDate ?? task?.design_due_date ?? '');
  const [direcionamento, setDirecionamento] = useState(draft?.direcionamento ?? task?.direcionamento ?? '');
  const [stage, setStage] = useState(draft?.stage ?? task?.stage ?? 'todo');
  const [priority, setPriority] = useState(draft?.priority ?? task?.priority ?? 'normal');
  const [subtasks, setSubtasks] = useState(draft?.subtasks ?? task?.subtasks ?? []);
  const [newSubtaskText, setNewSubtaskText] = useState('');
  const [saving, setSaving] = useState(false);

  // aprovação genérica da Demanda (etapa "Aprovação") — mesmo mecanismo que já
  // existia só pro Conteúdo (task_feedback/submit_content_review), estendido
  // pra cobrir os dois, já que a Mesa de Design junta os dois tipos de item
  const [feedback, setFeedback] = useState([]);
  const [showAdjustBox, setShowAdjustBox] = useState(false);
  const [adjustMessage, setAdjustMessage] = useState('');
  const [reviewSaving, setReviewSaving] = useState(false);

  const [attachments, setAttachments] = useState([]);
  const [attLoading, setAttLoading] = useState(editing);
  const [pendingFiles, setPendingFiles] = useState([]);
  const [uploadingNow, setUploadingNow] = useState(false);

  // comentários escritos antes de a demanda existir de fato (ver TaskComments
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

  useEffect(() => {
    if (!editing) return;
    let cancelled = false;
    listAttachments(task.id).then(({ data }) => { if (!cancelled) { setAttachments(data); setAttLoading(false); } });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, task?.id]);

  useEffect(() => {
    if (!editing || task.stage !== 'aprovacao') return;
    let cancelled = false;
    listFeedback(task.id).then(({ data }) => { if (!cancelled) setFeedback(data || []); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, task?.id, task?.stage]);

  // avisa uma vez que recuperou algo que não tinha sido salvo
  useEffect(() => {
    if (draft) toast('Rascunho recuperado — o que você tinha digitado ainda está aqui.');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // salva o rascunho localmente a cada mudança (com um pequeno atraso, pra
  // não gravar a cada tecla), até a pessoa salvar de verdade ou cancelar
  useEffect(() => {
    if (readOnly) return;
    const t = setTimeout(() => {
      saveDraft(draftKey, {
        title, description, clientId, categoryId, teamId, assigneeId, requesterName, dueDate, designDueDate,
        direcionamento, stage, priority, subtasks, comments: queuedComments,
      });
    }, 400);
    return () => clearTimeout(t);
  }, [readOnly, draftKey, title, description, clientId, categoryId, teamId, assigneeId, requesterName, dueDate, designDueDate, direcionamento, stage, priority, subtasks, queuedComments]);

  function handleClose() {
    clearDraft(draftKey);
    onClose();
  }

  // só interrompe o fechamento quando tem algo que seria perdido de verdade —
  // sem isso, confirmar toda vez vira só um clique extra sem sentido
  const isDirty = readOnly ? false : !editing
    ? Boolean(title.trim() || description.trim() || categoryId || teamId || assigneeId || requesterName.trim() || dueDate || designDueDate || direcionamento.trim() || priority !== 'normal' || stage !== 'todo' || pendingFiles.length || subtasks.length || queuedComments.length)
    : (
      title !== (task.title || '') ||
      description !== (task.description || '') ||
      categoryId !== (task.category_id || '') ||
      teamId !== (task.team_id || '') ||
      assigneeId !== (task.assignee_id || '') ||
      requesterName !== (task.requester_name || '') ||
      dueDate !== (task.due_date || '') ||
      designDueDate !== (task.design_due_date || '') ||
      direcionamento !== (task.direcionamento || '') ||
      stage !== task.stage ||
      priority !== task.priority ||
      JSON.stringify(subtasks) !== JSON.stringify(task.subtasks || [])
    );

  const [confirmOpen, setConfirmOpen] = useState(false);

  // chamado sempre que a pessoa tenta sair sem necessariamente salvar
  // (seta de voltar, Cancelar, Esc) — só interrompe mesmo que tenha algo a perder
  function requestClose() {
    if (isDirty) setConfirmOpen(true);
    else handleClose();
  }

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape' && !confirmOpen) requestClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmOpen, isDirty]);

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
    if (failCount) toast(`${failCount} anexo${failCount > 1 ? 's' : ''} não subiu${failCount > 1 ? 'ram' : ''}.`);
  }

  function removePendingFile(idx) {
    setPendingFiles((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleRemoveAttachment(att) {
    const { error } = await deleteAttachment(att);
    if (error) { toast('Não foi possível remover: ' + error.message); return; }
    setAttachments((prev) => prev.filter((a) => a.id !== att.id));
    toast('Anexo removido.');
  }

  async function handleDownload(att) {
    const { error } = await downloadAttachment(att);
    if (error) toast('Não foi possível baixar: ' + error.message);
  }

  // subtarefas (checklist) — vivem dentro do próprio registro da demanda
  // (coluna subtasks, jsonb), então editar aqui é só mexer no array local;
  // quem persiste de fato é o handleSave (ou, ao editar, o próximo Salvar)
  function addSubtask() {
    const text = newSubtaskText.trim();
    if (!text) return;
    setSubtasks((prev) => [...prev, { id: crypto.randomUUID(), text, done: false }]);
    setNewSubtaskText('');
  }

  function toggleSubtask(id) {
    setSubtasks((prev) => prev.map((s) => (s.id === id ? { ...s, done: !s.done } : s)));
  }

  function removeSubtask(id) {
    setSubtasks((prev) => prev.filter((s) => s.id !== id));
  }

  const clientName = clients.find((c) => c.id === task?.client_id)?.name;

  async function handleSave() {
    if (!title.trim()) { toast('Dê um título para a demanda.'); return; }
    if (!editing && allMode && !clientId) { toast('Selecione o cliente dessa demanda.'); return; }
    setSaving(true);
    const fields = {
      title: title.trim(),
      description: description.trim(),
      category_id: categoryId || null,
      team_id: teamId || null,
      assignee_id: assigneeId || null,
      requester_name: requesterName.trim() || null,
      due_date: dueDate || null,
      design_due_date: designDueDate || null,
      direcionamento: direcionamento.trim(),
      stage,
      priority,
      subtasks,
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
          if (failCount) toast(`Demanda criada, mas ${failCount} anexo${failCount > 1 ? 's' : ''} não subiu${failCount > 1 ? 'ram' : ''}.`);
        }
      }
    }
    setSaving(false);
    handleClose();
  }

  async function handleDelete() {
    const snapshot = task;
    handleClose();
    const { error } = await deleteTask(task.id);
    if (error) { toast('Não foi possível excluir: ' + error.message); return; }
    toast('Demanda excluída.', {
      actionLabel: 'Desfazer',
      onAction: async () => {
        await createTask({
          title: snapshot.title,
          description: snapshot.description,
          client_id: snapshot.client_id,
          team_id: snapshot.team_id,
          category_id: snapshot.category_id,
          assignee_id: snapshot.assignee_id,
          requester_name: snapshot.requester_name,
          due_date: snapshot.due_date,
          design_due_date: snapshot.design_due_date,
          direcionamento: snapshot.direcionamento,
          stage: snapshot.stage,
          priority: snapshot.priority,
        });
      },
    });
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

  async function handleArchiveToggle() {
    const next = !task.archived;
    const { error } = await updateTask(task.id, { archived: next });
    if (error) { toast('Não foi possível ' + (next ? 'arquivar' : 'desarquivar') + ': ' + error.message); return; }
    toast(next ? 'Demanda arquivada.' : 'Demanda desarquivada.');
    handleClose();
  }

  return (
    <>
      <div className="editor-panel">
        <div className="editor-panel-head">
          <button className="editor-back" onClick={requestClose} aria-label="Voltar"><IconChevronLeft /></button>
          <div className="editor-panel-head-titlewrap">
            <h2>{isSolicitacao ? 'Triar solicitação' : editing ? (readOnly ? 'Demanda' : 'Editar demanda') : 'Nova demanda'}</h2>
            {editing && !task.archived && (
              <span className="content-status-pill" style={{ background: stageColorVar(stage) }}>
                {stageLabel(stage)}
              </span>
            )}
          </div>
        </div>
        <div className="editor-panel-body">
          <div className="editor-panel-body-inner">
            {task?.archived && (
              <div className="callout-solicitacao" style={{ background: 'var(--surface-2)' }}>
                <strong style={{ color: 'var(--text-muted)' }}>Arquivada</strong>
                <p className="hint" style={{ marginTop: 0 }}>Essa demanda está arquivada — não aparece no Quadro/Lista. Desarquive pra voltar a mexer nela normalmente.</p>
              </div>
            )}
            {isSolicitacao && (task.purpose || task.requested_due_date || task.requester_name) && (
              <div className="callout-solicitacao">
                <strong>Pedido do cliente</strong>
                {task.requester_name && <p><strong>Solicitante:</strong> {task.requester_name}</p>}
                {task.purpose && <p><strong>Propósito:</strong> {linkify(task.purpose)}</p>}
                {task.requested_due_date && <p><strong>Prazo sugerido:</strong> {fmtDateLong(task.requested_due_date)}</p>}
                <p className="hint">Preencha responsável, prioridade e prazo abaixo e mude o status pra "A Fazer" pra aprovar.</p>
              </div>
            )}

            <div className="field field-title">
              <input id="f-title" type="text" value={title} disabled={readOnly}
                placeholder="Título da demanda…" onChange={(e) => setTitle(e.target.value)} autoFocus={!editing} />
            </div>

            <div className="modal-cols-wrap with-comments">
              {/* esquerda: tudo que é selecionado de uma lista pronta */}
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
                      <option value="">Selecione…</option>
                      {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                )}
                <div className="field">
                  <label htmlFor="f-requester">Solicitante</label>
                  <input id="f-requester" type="text" value={requesterName} disabled={readOnly}
                    placeholder="Quem pediu essa demanda…" onChange={(e) => setRequesterName(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="f-assignee">Responsável</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    {assigneeId && <span className="team-dot" style={{ background: personColorVar(assignableProfiles.find((p) => p.id === assigneeId)), flex: '0 0 auto' }} />}
                    <select id="f-assignee" value={assigneeId} disabled={readOnly} onChange={(e) => setAssigneeId(e.target.value)}>
                      <option value="">Sem responsável</option>
                      {assignableProfiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="f-category">Categoria</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    {categoryId && <span className="team-dot" style={{ background: categoryColorVar(categories.find((c) => c.id === categoryId)), flex: '0 0 auto' }} />}
                    <select id="f-category" value={categoryId} disabled={readOnly} onChange={(e) => setCategoryId(e.target.value)}>
                      <option value="">Sem categoria</option>
                      {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="f-team">Time</label>
                  <select id="f-team" value={teamId} disabled={readOnly} onChange={(e) => setTeamId(e.target.value)}>
                    <option value="">Sem time</option>
                    {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>Prioridade</label>
                  <div className="seg-group">
                    {[['baixa', 'Baixa'], ['normal', 'Normal'], ['alta', 'Alta']].map(([id, label]) => (
                      <SegButton key={id} active={priority === id} disabled={readOnly} onClick={() => setPriority(id)}>
                        {label}
                      </SegButton>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="f-due">Prazo</label>
                  <input id="f-due" type="date" value={dueDate} disabled={readOnly} onChange={(e) => setDueDate(e.target.value)} />
                </div>
                {/* prazo de entrega do design — separado do prazo geral da demanda,
                    porque pode ser diferente (ex: arte pronta antes do prazo final) */}
                <div className="field">
                  <label htmlFor="f-design-due">Entrega do design</label>
                  <input id="f-design-due" type="date" value={designDueDate} disabled={readOnly} onChange={(e) => setDesignDueDate(e.target.value)} />
                </div>
              </div>

              {/* direita: o que precisa ser digitado */}
              <div className="modal-col-main">
                <div className="field">
                  <label>Status</label>
                  <div className="seg-group">
                    {STAGES.map((s) => (
                      <SegButton key={s.id} active={stage === s.id} disabled={readOnly} onClick={() => setStage(s.id)}>
                        {s.label}
                      </SegButton>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="f-desc">Descrição</label>
                  <textarea id="f-desc" value={description} disabled={readOnly} style={{ minHeight: 110 }}
                    placeholder="Detalhes, contexto, links…" onChange={(e) => setDescription(e.target.value)} />
                </div>
                {/* briefing/referência pro design — só aparece preenchido quando
                    faz sentido (demanda que passa pelo design), mas o campo fica
                    sempre disponível pra não depender de marcar o time antes */}
                <div className="field">
                  <label htmlFor="f-direcionamento">Direcionamento ao design</label>
                  <textarea id="f-direcionamento" value={direcionamento} disabled={readOnly}
                    placeholder="Referência, briefing ou observação pro design…" onChange={(e) => setDirecionamento(e.target.value)} />
                </div>

                {editing && stage === 'aprovacao' && feedback.length > 0 && (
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

                {editing && !task.archived && stage === 'aprovacao' && (
                  <div className="field approval-actions">
                    <label>Aprovação</label>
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
                          <button className="btn btn-ghost" onClick={() => { setShowAdjustBox(false); setAdjustMessage(''); }} disabled={reviewSaving}>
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

                <div className="field">
                  <label>Subtarefas{subtasks.length > 0 ? ` — ${subtasks.filter((s) => s.done).length}/${subtasks.length}` : ''}</label>
                  <div className="subtask-list">
                    {subtasks.map((s) => (
                      <div className="subtask-item" key={s.id}>
                        <button
                          type="button"
                          className={`subtask-checkbox${s.done ? ' on' : ''}`}
                          disabled={readOnly}
                          onClick={() => toggleSubtask(s.id)}
                          aria-label={s.done ? 'Marcar como não feita' : 'Marcar como feita'}
                        />
                        <span className={`subtask-text${s.done ? ' done' : ''}`}>{s.text}</span>
                        {!readOnly && (
                          <button type="button" className="subtask-remove" onClick={() => removeSubtask(s.id)} aria-label="Remover subtarefa">&times;</button>
                        )}
                      </div>
                    ))}
                    {subtasks.length === 0 && <div className="empty-mini">Nenhuma subtarefa ainda.</div>}
                  </div>
                  {!readOnly && (
                    <div className="subtask-add-row">
                      <input
                        type="text"
                        value={newSubtaskText}
                        placeholder="Adicionar subtarefa…"
                        onChange={(e) => setNewSubtaskText(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSubtask(); } }}
                      />
                      <button type="button" className="btn btn-ghost" onClick={addSubtask}>+ Adicionar</button>
                    </div>
                  )}
                </div>
                <div className="field">
                  <label>Anexos</label>
                  <div className="attachment-list">
                    {editing && attLoading && <div className="empty-mini">Carregando anexos…</div>}
                    {editing && !attLoading && attachments.map((att) => (
                      <div className="attachment-item" key={att.id}>
                        <span className="attachment-name" onClick={() => handleDownload(att)}>{att.file_name}</span>
                        <span className="attachment-size">{fmtBytes(att.size_bytes)}</span>
                        {(!readOnly || att.uploaded_by === user?.id) && (
                          <button type="button" className="attachment-remove" onClick={() => handleRemoveAttachment(att)} aria-label="Remover anexo">&times;</button>
                        )}
                      </div>
                    ))}
                    {!editing && pendingFiles.map((f, i) => (
                      <div className="attachment-item" key={i}>
                        <span className="attachment-name">{f.name}</span>
                        <span className="attachment-size">{fmtBytes(f.size)}</span>
                        <button type="button" className="attachment-remove" onClick={() => removePendingFile(i)} aria-label="Remover anexo">&times;</button>
                      </div>
                    ))}
                    {editing && !attLoading && attachments.length === 0 && <div className="empty-mini">Nenhum anexo ainda.</div>}
                    {!editing && pendingFiles.length === 0 && <div className="empty-mini">Nenhum anexo ainda.</div>}
                  </div>
                  {canAttach && (
                    <label className={`btn btn-ghost attachment-add-btn${uploadingNow ? ' disabled' : ''}`}>
                      {uploadingNow ? 'Enviando…' : '+ Anexar arquivo'}
                      <input type="file" multiple disabled={uploadingNow} onChange={handleFilesSelected} style={{ display: 'none' }} />
                    </label>
                  )}
                </div>
              </div>

              {/* terceira coluna: conversa com scroll independente — ao criar,
                  o que for escrito fica numa fila e só é enviado quando salvar */}
              <div className="modal-col-comments">
                {editing ? (
                  <TaskComments taskId={task.id} highlightCommentId={highlightCommentId} />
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
            {editing && !readOnly && (task.stage === 'done' || task.archived) && (
              <button className="btn btn-ghost" onClick={handleArchiveToggle}>
                {task.archived ? 'Desarquivar' : 'Arquivar'}
              </button>
            )}
            <button className="btn btn-ghost" onClick={requestClose}>{readOnly ? 'Fechar' : 'Cancelar'}</button>
            {!readOnly && (
              <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {editing ? 'Salvar' : 'Criar demanda'}
              </button>
            )}
          </div>
        </div>
      </div>
      {confirmOpen && (
        <ConfirmDiscard
          onKeep={() => setConfirmOpen(false)}
          onDiscard={() => { setConfirmOpen(false); handleClose(); }}
        />
      )}
    </>
  );
}

function ConfirmDiscard({ onKeep, onDiscard }) {
  return (
    <div className="modal-backdrop confirm-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onKeep(); }}>
      <div className="modal confirm-modal">
        <div className="modal-body">
          <p className="confirm-text">Você tem alterações não salvas nessa demanda. Fechar mesmo assim?</p>
          <div className="modal-actions" style={{ justifyContent: 'flex-end' }}>
            <button className="btn btn-ghost" onClick={onKeep}>Continuar editando</button>
            <button className="btn btn-danger" onClick={onDiscard}>Fechar sem salvar</button>
          </div>
        </div>
      </div>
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
