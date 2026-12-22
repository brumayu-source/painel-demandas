import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { useData } from '../context/DataContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { IconSearch, IconMenu, IconArchive } from './icons.jsx';

const TITLES = { board: 'Quadro', list: 'Lista', overview: 'Painel geral', admin: 'Administração', solicitacoes: 'Solicitações', archived: 'Arquivadas', conteudo: 'Conteúdo', design: 'Design', mentions: 'Menções', fiscal: 'Fiscal' };

export default function Topbar({ view, search, setSearch, onMenuClick }) {
  const { canWrite } = useAuth();
  const { tasks, selectedClientId, archiveAllDone, unarchiveTasks } = useData();
  const toast = useToast();
  const [archiving, setArchiving] = useState(false);
  const allMode = selectedClientId === 'ALL';

  // só demandas de verdade entram na conta — conteúdo é um ambiente separado
  const doneCount = tasks.filter((t) => !t.content_format && t.stage === 'done' && !t.archived).length;

  async function handleArchiveAllDone() {
    setArchiving(true);
    const { data: ids, error } = await archiveAllDone();
    setArchiving(false);
    if (error) { toast('Não foi possível arquivar: ' + error.message); return; }
    if (!ids.length) { toast('Nenhuma demanda concluída pra arquivar.'); return; }
    toast(`${ids.length} demanda${ids.length > 1 ? 's' : ''} arquivada${ids.length > 1 ? 's' : ''}.`, {
      actionLabel: 'Desfazer',
      onAction: () => unarchiveTasks(ids),
    });
  }

  return (
    <div id="topbar">
      <button className="menu-btn" onClick={onMenuClick} aria-label="Abrir menu">
        <IconMenu />
      </button>
      <h1>{TITLES[view] || ''}</h1>
      {!canWrite && (view === 'board' || view === 'list' || view === 'conteudo') && <span className="readonly-pill">Somente visualização</span>}
      {(view === 'board' || view === 'list' || view === 'conteudo') && (
        <div className="search-box">
          <IconSearch />
          <input type="text" placeholder="Buscar demandas…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      )}
      {canWrite && allMode && (view === 'board' || view === 'list') && doneCount > 0 && (
        <button type="button" className="btn btn-ghost archive-done-btn" onClick={handleArchiveAllDone} disabled={archiving}>
          <IconArchive />
          {archiving ? 'Arquivando…' : `Arquivar concluídas (${doneCount})`}
        </button>
      )}
    </div>
  );
}
