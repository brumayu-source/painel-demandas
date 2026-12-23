import { useEffect, useMemo, useState } from 'react';
import { useData } from '../context/DataContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { usePresence } from '../context/PresenceContext.jsx';
import { STAGES, stageColorVar, teamColorVar, categoryColorVar, personColorVar, daysDiff, todayStr, relDays, initials, sortTasks } from '../lib/format.js';
import { IconDots, IconInbox } from '../components/icons.jsx';
import TaskModal from '../components/TaskModal.jsx';
import FilterBar from '../components/FilterBar.jsx';

export default function BoardView({
  activeTeamIds, setActiveTeamIds, activeAssigneeIds, setActiveAssigneeIds,
  activeClientIds, setActiveClientIds, activeCategoryIds, setActiveCategoryIds,
  search, openNewSignal, onConsumeNewSignal,
}) {
  const { tasks, teams, clients, categories, assignableProfiles, selectedClientId, updateTask, canWrite } = useData();
  const toast = useToast();
  const { isOnline } = usePresence();
  const [modalTask, setModalTask] = useState(undefined); // undefined = closed, null = new, obj = edit
  const [openMenuId, setOpenMenuId] = useState(null);
  const [dragId, setDragId] = useState(null);
  const [sortBy, setSortBy] = useState('created');
  const allMode = selectedClientId === 'ALL';

  useEffect(() => {
    if (openNewSignal) {
      setModalTask(null);
      onConsumeNewSignal();
    }
  }, [openNewSignal, onConsumeNewSignal]);

  const teamById = (id) => teams.find((t) => t.id === id);
  const categoryById = (id) => categories.find((c) => c.id === id);
  const profileById = (id) => assignableProfiles.find((p) => p.id === id);
  const clientById = (id) => clients.find((c) => c.id === id);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (t.content_format) return false; // conteúdo é ambiente separado — fica só na aba Conteúdo
      if (t.stage === 'solicitado') return false; // fica só na aba Solicitações, até ser triada
      if (t.archived) return false; // fica só na aba Arquivadas
      if (activeTeamIds !== null && t.team_id && !activeTeamIds.includes(t.team_id)) return false;
      if (activeAssigneeIds !== null && t.assignee_id && !activeAssigneeIds.includes(t.assignee_id)) return false;
      if (activeClientIds !== null && !activeClientIds.includes(t.client_id)) return false;
      if (activeCategoryIds !== null && t.category_id && !activeCategoryIds.includes(t.category_id)) return false;
      if (q) {
        const hay = (t.title + ' ' + (t.description || '')).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, activeTeamIds, activeAssigneeIds, activeClientIds, activeCategoryIds, search]);

  async function moveTask(id, stage) {
    setOpenMenuId(null);
    const { error } = await updateTask(id, { stage });
    if (error) toast('Não foi possível mover: ' + error.message);
  }

  return (
    <>
      <FilterBar
        activeTeamIds={activeTeamIds} setActiveTeamIds={setActiveTeamIds}
        activeAssigneeIds={activeAssigneeIds} setActiveAssigneeIds={setActiveAssigneeIds}
        activeCategoryIds={activeCategoryIds} setActiveCategoryIds={setActiveCategoryIds}
        activeClientIds={activeClientIds} setActiveClientIds={setActiveClientIds}
        sortBy={sortBy} setSortBy={setSortBy}
      />
      <div className="board-cols">
      {STAGES.map((st) => {
        const items = sortTasks(visible.filter((t) => t.stage === st.id), sortBy);
        return (
          <div
            key={st.id}
            className="board-col"
            onDragOver={(e) => { if (canWrite) e.preventDefault(); }}
            onDrop={(e) => {
              e.preventDefault();
              if (!canWrite || !dragId) return;
              moveTask(dragId, st.id);
              setDragId(null);
            }}
          >
            <div className="board-col-head">
              <span className="stage-dot" style={{ background: stageColorVar(st.id) }} />
              <h3>{st.label}</h3>
              <span className="n mono">{items.length}</span>
            </div>
            <div className="col-drop">
              {items.length === 0 && <div className="empty-col"><IconInbox />Nenhuma demanda</div>}
              {items.map((t) => {
                const team = teamById(t.team_id);
                const isDesignTeam = team && team.name.trim().toLowerCase() === 'design';
                const category = categoryById(t.category_id);
                const assignee = profileById(t.assignee_id);
                const client = allMode ? clientById(t.client_id) : null;
                let due = null;
                if (t.stage !== 'done' && t.due_date) {
                  const d = daysDiff(t.due_date, todayStr());
                  const cls = d < 0 ? 'crit' : d <= 3 ? 'warn' : '';
                  due = <span className={`due-pill ${cls}`}>{d < 0 ? 'atrasada · ' : ''}{relDays(t.due_date)}</span>;
                }
                const subtaskTotal = t.subtasks?.length || 0;
                const subtaskDone = subtaskTotal ? t.subtasks.filter((s) => s.done).length : 0;
                return (
                  <div
                    key={t.id}
                    className="card"
                    style={{ borderLeftColor: categoryColorVar(category) }}
                    draggable={canWrite}
                    onDragStart={() => setDragId(t.id)}
                    onDragEnd={() => setDragId(null)}
                    onClick={(e) => { if (!e.target.closest('[data-stop]')) setModalTask(t); }}
                  >
                    <div className="card-top">
                      {/* categoria vira a etiqueta colorida acima do título (igual o concept v1)
                          — na prática é o campo que vocês preenchem card a card (Social Media,
                          Documentação, etc.); "time" costuma ficar vazio, então não dava pra
                          usar ele como a cor principal do card */}
                      <div className="card-top-main">
                        {category && <div className="card-cat-tag" style={{ color: categoryColorVar(category) }}>{category.name}</div>}
                        <div className="card-title">{t.title}</div>
                        {client && <div className="card-client">{client.name}</div>}
                      </div>
                      {canWrite && (
                        <button
                          className="card-menu-btn"
                          data-stop
                          onClick={(e) => { e.stopPropagation(); setOpenMenuId(openMenuId === t.id ? null : t.id); }}
                        >
                          <IconDots />
                        </button>
                      )}
                    </div>
                    {openMenuId === t.id && (
                      <div className="card-inline-menu" data-stop>
                        {STAGES.filter((s) => s.id !== t.stage).map((s) => (
                          <button key={s.id} style={{ color: 'var(--text-secondary)' }} onClick={() => moveTask(t.id, s.id)}>
                            → {s.label}
                          </button>
                        ))}
                      </div>
                    )}
                    {subtaskTotal > 0 && (
                      <div className="progress-wrap">
                        <span className="progress-frac mono">{subtaskDone}/{subtaskTotal}</span>
                        <div className="progress-track">
                          <div className="progress-fill" style={{ width: Math.round((subtaskDone / subtaskTotal) * 100) + '%' }} />
                        </div>
                      </div>
                    )}
                    <div className="card-meta">
                      {team && (
                        <span className="team-tag">
                          <span className="team-dot" style={{ background: teamColorVar(team) }} />
                          {team.name}
                        </span>
                      )}
                      {t.priority === 'alta' && <span className="priority-flag">● alta</span>}
                      {assignee && (
                        <span className="avatar-wrap" title={assignee.name}>
                          {assignee.avatar_url ? (
                            <img className="avatar avatar-img" src={assignee.avatar_url} alt="" />
                          ) : (
                            <span className="avatar" style={{ background: personColorVar(assignee), color: '#fff' }}>
                              {initials(assignee.name)}
                            </span>
                          )}
                          {isOnline(assignee.id) && <span className="presence-dot presence-dot-card" />}
                        </span>
                      )}
                      {/* data de entrega do design — só pros cards do time Design,
                          além do prazo geral (que continua valendo pra atraso) */}
                      {isDesignTeam && t.design_due_date && (
                        <span className="design-due-pill">Design · {relDays(t.design_due_date)}</span>
                      )}
                      {due}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      {modalTask !== undefined && <TaskModal task={modalTask} onClose={() => setModalTask(undefined)} />}
      </div>
    </>
  );
}
