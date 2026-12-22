import { useEffect, useMemo, useState } from 'react';
import { useData } from '../context/DataContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { fmtDateShort, fmtDateLong } from '../lib/format.js';
import TaskModal from '../components/TaskModal.jsx';
import ContentModal from '../components/ContentModal.jsx';

// Mesa de Design: junta num só lugar o que precisa passar pelo design —
// Conteúdo (Social Media) que já está em "design"/"aprovação do design" +
// Demandas marcadas com o time "Design" — pra quem faz arte não precisar
// ficar pulando entre o Quadro e o Conteúdo pra ver tudo que tem pra fazer.
// Visível pra todo mundo, igual o Conteúdo hoje (não é restrito por papel).
const COLUMNS = [
  { id: 'pra_fazer', label: 'Pra fazer' },
  { id: 'em_producao', label: 'Em produção' },
  { id: 'aguardando_aprovacao', label: 'Aguardando aprovação' },
];

function columnFor(task) {
  if (task.content_format) {
    return task.stage === 'aprovacao_design' ? 'aguardando_aprovacao' : 'em_producao';
  }
  if (task.stage === 'todo') return 'pra_fazer';
  if (task.stage === 'doing') return 'em_producao';
  return 'aguardando_aprovacao'; // 'aprovacao'
}

export default function DesignView() {
  const { tasks, teams, clients, selectedClientId, listFeedbackForTasks, submitContentReview } = useData();
  const toast = useToast();
  const allMode = selectedClientId === 'ALL';

  const [openItem, setOpenItem] = useState(undefined); // undefined fechado, {task, isContent}
  const [feedbackByTask, setFeedbackByTask] = useState({});
  const [adjustFor, setAdjustFor] = useState(null); // id da task com a caixa de "pedir ajuste" aberta
  const [adjustMessage, setAdjustMessage] = useState('');
  const [reviewSavingId, setReviewSavingId] = useState(null);

  const designTeamIds = useMemo(
    () => teams.filter((t) => t.name.trim().toLowerCase() === 'design').map((t) => t.id),
    [teams]
  );

  const items = useMemo(() => {
    return tasks
      .filter((t) => !t.archived)
      .filter((t) => (
        t.content_format
          ? (t.stage === 'design' || t.stage === 'aprovacao_design')
          : (t.team_id && designTeamIds.includes(t.team_id) && t.stage !== 'done')
      ))
      .map((t) => ({ task: t, isContent: Boolean(t.content_format), col: columnFor(t) }));
  }, [tasks, designTeamIds]);

  const taskIds = useMemo(() => items.map((i) => i.task.id), [items]);
  const taskIdsKey = taskIds.join(',');

  async function reloadFeedback(ids) {
    if (!ids.length) { setFeedbackByTask({}); return; }
    const { data } = await listFeedbackForTasks(ids);
    const byTask = {};
    (data || []).forEach((f) => { (byTask[f.task_id] = byTask[f.task_id] || []).push(f); });
    setFeedbackByTask(byTask);
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!taskIds.length) { setFeedbackByTask({}); return; }
      const { data } = await listFeedbackForTasks(taskIds);
      if (cancelled) return;
      const byTask = {};
      (data || []).forEach((f) => { (byTask[f.task_id] = byTask[f.task_id] || []).push(f); });
      setFeedbackByTask(byTask);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskIdsKey]);

  async function handleApprove(taskId) {
    setReviewSavingId(taskId);
    const { error } = await submitContentReview(taskId, 'approved');
    setReviewSavingId(null);
    if (error) { toast('Não foi possível aprovar: ' + error.message); return; }
    toast('Aprovado!');
    reloadFeedback(taskIds);
  }

  async function handleRequestChanges(taskId) {
    if (!adjustMessage.trim()) { toast('Descreva o que precisa ajustar.'); return; }
    setReviewSavingId(taskId);
    const { error } = await submitContentReview(taskId, 'changes_requested', adjustMessage.trim());
    setReviewSavingId(null);
    if (error) { toast('Não foi possível enviar: ' + error.message); return; }
    toast('Pedido de ajuste enviado.');
    setAdjustFor(null);
    setAdjustMessage('');
    reloadFeedback(taskIds);
  }

  return (
    <div className="design-view">
      <div className="content-toolbar">
        <div className="design-view-sub">Conteúdo em design + demandas do time Design, tudo num só lugar.</div>
      </div>

      {designTeamIds.length === 0 && (
        <div className="design-empty-banner">
          Ainda não existe um time chamado <strong>Design</strong> — crie um em Administração → Times pra também
          aparecerem aqui as demandas desse time (o Conteúdo já aparece normalmente).
        </div>
      )}

      <div className="design-board">
        {COLUMNS.map((col) => {
          const colItems = items.filter((i) => i.col === col.id);
          return (
            <div className="design-col" key={col.id}>
              <div className="design-col-head">
                <span>{col.label}</span>
                <span className="count mono">{colItems.length}</span>
              </div>
              <div className="design-col-body">
                {colItems.map(({ task, isContent }) => {
                  const clientName = allMode ? clients.find((c) => c.id === task.client_id)?.name : null;
                  const taskFeedback = feedbackByTask[task.id] || [];
                  const lastFeedback = taskFeedback[taskFeedback.length - 1];
                  const inApproval = col.id === 'aguardando_aprovacao';
                  const adjustOpen = adjustFor === task.id;
                  return (
                    <div className="design-card" key={task.id}>
                      <button type="button" className="design-card-main" onClick={() => setOpenItem({ task, isContent })}>
                        <div className="design-card-head">
                          <span className={`type-badge ${isContent ? 'conteudo' : 'demanda'}`}>
                            {isContent ? 'Conteúdo' : 'Demanda'}
                          </span>
                          {clientName && <span className="design-card-client">{clientName}</span>}
                        </div>
                        <div className="design-card-title">{task.title}</div>
                        {(task.design_due_date || task.due_date) && (
                          <div className="design-card-dates">
                            {task.design_due_date && (
                              <span className="chip design-date">Entrega: {fmtDateShort(task.design_due_date)}</span>
                            )}
                            {isContent && task.due_date && (
                              <span className="chip pub-date">Publicação: {fmtDateShort(task.due_date)}</span>
                            )}
                          </div>
                        )}
                        {task.direcionamento?.trim() && (
                          <div className="design-card-direcionamento">{task.direcionamento.trim()}</div>
                        )}
                        {lastFeedback && (
                          <div className={`design-card-feedback ${lastFeedback.action}`}>
                            {lastFeedback.action === 'approved' ? 'Aprovado por ' : 'Ajuste pedido por '}
                            {lastFeedback.author_name || 'alguém'} · {fmtDateLong(lastFeedback.created_at)}
                          </div>
                        )}
                      </button>

                      {inApproval && (
                        <div className="design-card-approval">
                          {!adjustOpen ? (
                            <div className="design-card-approval-actions">
                              <button
                                className="mini-btn approve"
                                disabled={reviewSavingId === task.id}
                                onClick={() => handleApprove(task.id)}
                              >
                                Aprovar
                              </button>
                              <button
                                className="mini-btn request"
                                disabled={reviewSavingId === task.id}
                                onClick={() => { setAdjustFor(task.id); setAdjustMessage(''); }}
                              >
                                Pedir ajuste
                              </button>
                            </div>
                          ) : (
                            <div className="design-card-adjust">
                              <textarea
                                value={adjustMessage}
                                onChange={(e) => setAdjustMessage(e.target.value)}
                                placeholder="O que precisa ajustar?"
                                autoFocus
                              />
                              <div className="design-card-approval-actions">
                                <button className="mini-btn" onClick={() => { setAdjustFor(null); setAdjustMessage(''); }}>
                                  Cancelar
                                </button>
                                <button
                                  className="mini-btn request"
                                  disabled={reviewSavingId === task.id || !adjustMessage.trim()}
                                  onClick={() => handleRequestChanges(task.id)}
                                >
                                  Enviar
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                {colItems.length === 0 && <div className="empty-mini">Nada por aqui.</div>}
              </div>
            </div>
          );
        })}
      </div>

      {openItem !== undefined && openItem.isContent && (
        <ContentModal task={openItem.task} onClose={() => setOpenItem(undefined)} />
      )}
      {openItem !== undefined && !openItem.isContent && (
        <TaskModal task={openItem.task} onClose={() => setOpenItem(undefined)} />
      )}
    </div>
  );
}
