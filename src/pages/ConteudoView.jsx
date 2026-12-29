import { useEffect, useMemo, useState } from 'react';
import { useData } from '../context/DataContext.jsx';
import {
  contentFormatLabel, contentStatusLabel, contentStatusColorVar, CONTENT_STAGES, personColorVar, initials, fmtDateShort,
  MONTHS_LONG, WEEKDAYS_SHORT, buildCalendarWeeks,
} from '../lib/format.js';
import { IconPlay, IconContent, IconChevronLeft, IconChevronRight } from '../components/icons.jsx';
import ContentModal from '../components/ContentModal.jsx';
import FilterBar from '../components/FilterBar.jsx';

export default function ConteudoView({
  activeTeamIds, setActiveTeamIds, activeAssigneeIds, setActiveAssigneeIds,
  activeClientIds, setActiveClientIds, activeCategoryIds, setActiveCategoryIds,
  search,
}) {
  const { tasks, clients, assignableProfiles, selectedClientId, canWrite, attachmentsByTask, getAttachmentUrl, updateTask } = useData();
  const allMode = selectedClientId === 'ALL';
  const [openTask, setOpenTask] = useState(undefined); // undefined = fechado, null = novo, obj = editar
  // dia clicado no calendário (quando vazio) — pré-preenche a data do novo
  // conteúdo, pra não precisar digitar de novo o que você acabou de clicar
  const [newContentDate, setNewContentDate] = useState(null);
  // id do conteúdo sendo arrastado no calendário — solta numa outra data e
  // já reagenda, sem precisar abrir o card
  const [dragTaskId, setDragTaskId] = useState(null);
  const [thumbByTask, setThumbByTask] = useState({});
  const [cal, setCal] = useState(() => { const d = new Date(); return { year: d.getFullYear(), month: d.getMonth() }; });
  const [showArchived, setShowArchived] = useState(false);
  // calendário é ótimo pra planejar prazos, mas péssimo pra enxergar a arte
  // em si (cada dia vira uma caixinha de 18px) — a Grade existe pra isso:
  // todo o conteúdo do período, com a miniatura em destaque, estilo feed.
  const [viewMode, setViewMode] = useState('calendar'); // 'calendar' | 'grid'

  const contentTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (!t.content_format) return false;
      if (t.archived) return false;
      if (activeTeamIds !== null && t.team_id && !activeTeamIds.includes(t.team_id)) return false;
      if (activeAssigneeIds !== null && t.assignee_id && !activeAssigneeIds.includes(t.assignee_id)) return false;
      if (activeClientIds !== null && !activeClientIds.includes(t.client_id)) return false;
      if (activeCategoryIds !== null && t.category_id && !activeCategoryIds.includes(t.category_id)) return false;
      if (q && !t.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tasks, activeTeamIds, activeAssigneeIds, activeClientIds, activeCategoryIds, search]);

  // conteúdo é um ambiente separado das demandas — então os arquivados dele
  // também ficam aqui dentro, não na aba Arquivadas geral
  const archivedContentTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (!t.content_format) return false;
      if (!t.archived) return false;
      if (activeTeamIds !== null && t.team_id && !activeTeamIds.includes(t.team_id)) return false;
      if (activeAssigneeIds !== null && t.assignee_id && !activeAssigneeIds.includes(t.assignee_id)) return false;
      if (activeClientIds !== null && !activeClientIds.includes(t.client_id)) return false;
      if (activeCategoryIds !== null && t.category_id && !activeCategoryIds.includes(t.category_id)) return false;
      if (q && !t.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tasks, activeTeamIds, activeAssigneeIds, activeClientIds, activeCategoryIds, search]);

  // gera a miniatura (primeira imagem) de cada item, conforme os anexos chegam
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const next = {};
      for (const t of [...contentTasks, ...archivedContentTasks]) {
        const atts = attachmentsByTask[t.id] || [];
        const first = atts.find((a) => (a.content_type || '').startsWith('image/'));
        const key = first ? first.id : null;
        if (!first || thumbByTask[t.id + ':' + key]) continue;
        const url = await getAttachmentUrl(first);
        if (url) next[t.id + ':' + key] = url;
      }
      if (!cancelled && Object.keys(next).length) setThumbByTask((prev) => ({ ...prev, ...next }));
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attachmentsByTask, contentTasks, archivedContentTasks]);

  function thumbFor(t) {
    const atts = attachmentsByTask[t.id] || [];
    const first = atts.find((a) => (a.content_type || '').startsWith('image/'));
    if (!first) return { url: null, count: 0 };
    return { url: thumbByTask[t.id + ':' + first.id] || null, count: atts.filter((a) => (a.content_type || '').startsWith('image/')).length };
  }

  const byDate = useMemo(() => {
    const map = {};
    contentTasks.forEach((t) => { if (t.due_date) (map[t.due_date] = map[t.due_date] || []).push(t); });
    return map;
  }, [contentTasks]);

  const noDate = useMemo(() => contentTasks.filter((t) => !t.due_date), [contentTasks]);

  // mesma lista da Grade, só que ordenada por data (sem data vai pro fim) —
  // assim dá pra bater o olho em tudo que está planejado, em vez de abrir
  // mês por mês no calendário só pra ver a arte de cada item
  const gridTasks = useMemo(() => {
    return [...contentTasks].sort((a, b) => {
      if (!a.due_date && !b.due_date) return 0;
      if (!a.due_date) return 1;
      if (!b.due_date) return -1;
      return a.due_date.localeCompare(b.due_date);
    });
  }, [contentTasks]);

  const weeks = useMemo(() => buildCalendarWeeks(cal.year, cal.month), [cal]);

  function goMonth(delta) {
    setCal(({ year, month }) => {
      let m = month + delta;
      let y = year;
      if (m < 0) { m = 11; y -= 1; }
      if (m > 11) { m = 0; y += 1; }
      return { year: y, month: m };
    });
  }

  function goToday() {
    const d = new Date();
    setCal({ year: d.getFullYear(), month: d.getMonth() });
  }

  const monthLabel = `${MONTHS_LONG[cal.month].charAt(0).toUpperCase()}${MONTHS_LONG[cal.month].slice(1)} de ${cal.year}`;

  return (
    <div>
      <FilterBar
        activeTeamIds={activeTeamIds} setActiveTeamIds={setActiveTeamIds}
        activeAssigneeIds={activeAssigneeIds} setActiveAssigneeIds={setActiveAssigneeIds}
        activeCategoryIds={activeCategoryIds} setActiveCategoryIds={setActiveCategoryIds}
        activeClientIds={activeClientIds} setActiveClientIds={setActiveClientIds}
      />
      <div className="content-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <div className="seg-group">
            <button type="button" className={`seg-btn${viewMode === 'calendar' ? ' on' : ''}`} onClick={() => setViewMode('calendar')}>Calendário</button>
            <button type="button" className={`seg-btn${viewMode === 'grid' ? ' on' : ''}`} onClick={() => setViewMode('grid')}>Grade</button>
          </div>
          {viewMode === 'calendar' && (
            <div className="cal-nav">
              <button type="button" onClick={() => goMonth(-1)} aria-label="Mês anterior"><IconChevronLeft /></button>
              <span className="cal-month-label">{monthLabel}</span>
              <button type="button" onClick={() => goMonth(1)} aria-label="Próximo mês"><IconChevronRight /></button>
              <button type="button" className="btn btn-ghost" style={{ padding: '5px 12px' }} onClick={goToday}>Hoje</button>
            </div>
          )}
        </div>
        {canWrite && (
          <button className="btn btn-primary" onClick={() => { setOpenTask(null); setNewContentDate(null); }}>
            + Novo conteúdo
          </button>
        )}
      </div>

      {/* legenda com os 7 estágios granulares do fluxo (Design/Publicação)
          — antes só cobria 3 estados genéricos de aprovação, que não davam
          mais conta do fluxo novo (copy/design como portões separados) */}
      <div className="content-legend">
        {CONTENT_STAGES.map((s) => (
          <span key={s.id}><span className="legend-dot" style={{ background: s.colorVar }} /> {s.label}</span>
        ))}
      </div>

      {contentTasks.length === 0 && (
        <div style={{ margin: '4px 0 18px', color: 'var(--text-muted)', fontSize: 12.5 }}>
          Nenhum conteúdo ainda{canWrite ? ' — clique em "+ Novo conteúdo" pra criar um post, carrossel, story ou vídeo.' : '.'}
        </div>
      )}

      {viewMode === 'calendar' ? (
        <>
          <div className="cal-wrap">
            <div className="cal-grid">
              {WEEKDAYS_SHORT.map((w) => <div key={w} className="cal-weekday-head">{w}</div>)}
              {weeks.map((week, wi) => week.map((cell) => {
                const items = byDate[cell.date] || [];
                return (
                  <div
                    key={wi + '-' + cell.date}
                    className={`cal-cell${cell.inMonth ? '' : ' out'}${cell.isToday ? ' today' : ''}${canWrite ? ' clickable' : ''}`}
                    // clica no vazio do dia (fora de um cal-item, que já para
                    // a propagação) pra criar um conteúdo novo com a data já
                    // preenchida — e também é o alvo de soltar um card arrastado
                    onClick={() => { if (canWrite) { setNewContentDate(cell.date); setOpenTask(null); } }}
                    onDragOver={(e) => { if (canWrite && dragTaskId) e.preventDefault(); }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (!canWrite || !dragTaskId) return;
                      updateTask(dragTaskId, { due_date: cell.date });
                      setDragTaskId(null);
                    }}
                  >
                    <div className="cal-day-num">{cell.day}</div>
                    {items.map((t) => (
                      <CalItem
                        key={t.id} task={t} assignee={assignableProfiles.find((p) => p.id === t.assignee_id)}
                        onClick={() => setOpenTask(t)}
                        draggable={canWrite}
                        onDragStart={() => setDragTaskId(t.id)}
                        onDragEnd={() => setDragTaskId(null)}
                      />
                    ))}
                  </div>
                );
              }))}
            </div>
          </div>

          {noDate.length > 0 && (
            <div style={{ marginTop: 26 }}>
              <div className="side-section-label" style={{ padding: '0 0 8px', color: 'var(--text-muted)' }}>
                Sem data de postagem definida
              </div>
              <div className="content-grid">
                {noDate.map((t) => {
                  const { url, count } = thumbFor(t);
                  const client = allMode ? clients.find((c) => c.id === t.client_id) : null;
                  const assignee = assignableProfiles.find((p) => p.id === t.assignee_id);
                  return (
                    <ContentCard key={t.id} task={t} thumbUrl={url} imgCount={count} client={client} assignee={assignee}
                      onClick={() => setOpenTask(t)} />
                  );
                })}
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="content-grid">
          {gridTasks.map((t) => {
            const { url, count } = thumbFor(t);
            const client = allMode ? clients.find((c) => c.id === t.client_id) : null;
            const assignee = assignableProfiles.find((p) => p.id === t.assignee_id);
            return (
              <ContentCard key={t.id} task={t} thumbUrl={url} imgCount={count} client={client} assignee={assignee}
                onClick={() => setOpenTask(t)} />
            );
          })}
        </div>
      )}

      {archivedContentTasks.length > 0 && (
        <div style={{ marginTop: 26 }}>
          <button
            type="button"
            className="side-section-label"
            style={{ padding: '0 0 8px', color: 'var(--text-muted)', background: 'none', border: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
            onClick={() => setShowArchived((v) => !v)}
          >
            {showArchived ? '▾' : '▸'} Arquivados ({archivedContentTasks.length})
          </button>
          {showArchived && (
            <div className="content-grid">
              {archivedContentTasks.map((t) => {
                const { url, count } = thumbFor(t);
                const client = allMode ? clients.find((c) => c.id === t.client_id) : null;
                const assignee = assignableProfiles.find((p) => p.id === t.assignee_id);
                return (
                  <ContentCard key={t.id} task={t} thumbUrl={url} imgCount={count} client={client} assignee={assignee}
                    onClick={() => setOpenTask(t)} />
                );
              })}
            </div>
          )}
        </div>
      )}

      {openTask !== undefined && (
        <ContentModal
          task={openTask}
          initialDueDate={newContentDate}
          onClose={() => { setOpenTask(undefined); setNewContentDate(null); }}
        />
      )}
    </div>
  );
}

function CalItem({ task, assignee, onClick, draggable, onDragStart, onDragEnd }) {
  const { editorialTags, platforms } = useData();
  // card do calendário no mesmo nível de detalhe do mensal de referência da
  // Giulia: título + responsável sempre visíveis, e 3 fileiras separadas por
  // tipo de etiqueta (plataforma / formato / linha editorial) — antes isso
  // tudo só aparecia no tooltip (hover) de uma caixinha de 18px
  const taskEditorialTags = task.editorial_tag_ids?.length
    ? editorialTags.filter((t) => task.editorial_tag_ids.includes(t.id))
    : [];
  const taskPlatforms = task.platform_ids?.length
    ? platforms.filter((p) => task.platform_ids.includes(p.id))
    : [];
  return (
    <button type="button" className="cal-item" style={{ borderLeftColor: contentStatusColorVar(task.stage) }}
      // para a propagação pro cal-cell por baixo, senão clicar no card também
      // dispara o clique do dia vazio (abriria os dois modais em sequência)
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      title={contentStatusLabel(task.stage)}
      draggable={draggable}
      onDragStart={(e) => { e.stopPropagation(); onDragStart?.(); }}
      onDragEnd={(e) => { e.stopPropagation(); onDragEnd?.(); }}
    >
      <span className="cal-item-title">{task.title}</span>
      {assignee && <span className="cal-item-assignee">{assignee.name}</span>}
      {taskPlatforms.length > 0 && (
        <span className="cal-item-tag-row">
          {taskPlatforms.map((p) => <span className="content-platform-tag" key={p.id}>{p.name}</span>)}
        </span>
      )}
      <span className="cal-item-tag-row">
        <span className="content-format-tag">{contentFormatLabel(task.content_format)}</span>
      </span>
      {taskEditorialTags.length > 0 && (
        <span className="cal-item-tag-row">
          {taskEditorialTags.map((t) => <span className="content-editorial-tag" key={t.id}>{t.name}</span>)}
        </span>
      )}
    </button>
  );
}

function ContentCard({ task, thumbUrl, imgCount, client, assignee, onClick }) {
  const { platforms, editorialTags } = useData();
  const taskPlatforms = task.platform_ids?.length
    ? platforms.filter((p) => task.platform_ids.includes(p.id))
    : [];
  const taskEditorialTags = task.editorial_tag_ids?.length
    ? editorialTags.filter((t) => task.editorial_tag_ids.includes(t.id))
    : [];
  return (
    <button className="content-card" onClick={onClick}>
      <div className="content-thumb">
        {task.content_format === 'video' ? (
          <div className="content-thumb-placeholder"><IconPlay /><span>Vídeo</span></div>
        ) : thumbUrl ? (
          <img src={thumbUrl} alt="" />
        ) : (
          <div className="content-thumb-placeholder"><IconContent /><span>Sem arte</span></div>
        )}
        <span className="content-stage-badge" style={{ background: contentStatusColorVar(task.stage) }}>{contentStatusLabel(task.stage)}</span>
        {(client || (task.content_format === 'carrossel' && imgCount > 1)) && (
          <div className="content-thumb-topright">
            {task.content_format === 'carrossel' && imgCount > 1 && (
              <span className="content-thumb-count">{imgCount} fotos</span>
            )}
            {client && <span className="content-client-badge">{client.name}</span>}
          </div>
        )}
      </div>
      <div className="content-card-body">
        <div className="content-card-title">{task.title}</div>
        <div className="content-card-meta">
          <span className="content-format-tag">{contentFormatLabel(task.content_format)}</span>
          {taskEditorialTags.map((t) => <span className="content-editorial-tag" key={t.id}>{t.name}</span>)}
          {taskPlatforms.map((p) => <span className="content-platform-tag" key={p.id}>{p.name}</span>)}
          {task.due_date && <span className="due-pill mono">{fmtDateShort(task.due_date)}</span>}
          {assignee && (
            assignee.avatar_url ? (
              <img className="avatar avatar-img" title={assignee.name} style={{ width: 18, height: 18 }} src={assignee.avatar_url} alt="" />
            ) : (
              <span className="avatar" title={assignee.name} style={{ width: 18, height: 18, fontSize: 8.5, background: personColorVar(assignee), color: '#fff' }}>
                {initials(assignee.name)}
              </span>
            )
          )}
        </div>
      </div>
    </button>
  );
}
