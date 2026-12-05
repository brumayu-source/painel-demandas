import { useAuth } from '../context/AuthContext.jsx';
import { IconSearch, IconMenu } from './icons.jsx';

const TITLES = { board: 'Quadro', list: 'Lista', overview: 'Painel geral', admin: 'Administração', solicitacoes: 'Solicitações', archived: 'Arquivadas', conteudo: 'Conteúdo', mentions: 'Menções' };

export default function Topbar({ view, search, setSearch, onMenuClick }) {
  const { canWrite } = useAuth();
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
    </div>
  );
}
