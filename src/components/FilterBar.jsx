import { useState } from 'react';
import { useData } from '../context/DataContext.jsx';
import { IconChevron } from './icons.jsx';
import { personColorVar, categoryColorVar, initials } from '../lib/format.js';

// Barra de filtros no estilo Notion: botões-pílula que abrem um menu de
// seleção múltipla, em vez de depender só da lista fixa da sidebar.
// Mantém o mesmo formato de estado da Sidebar (null = tudo ativo, array =
// lista explícita de ids ativos), então os dois convivem sem conflito.
export default function FilterBar({
  activeTeamIds, setActiveTeamIds,
  activeAssigneeIds, setActiveAssigneeIds,
  activeCategoryIds, setActiveCategoryIds,
  activeClientIds, setActiveClientIds,
  sortBy, setSortBy,
}) {
  const { teams, categories, assignableProfiles, clients, selectedClientId } = useData();
  const [openKey, setOpenKey] = useState(null);
  const allMode = selectedClientId === 'ALL';

  function toggle(key) {
    setOpenKey((k) => (k === key ? null : key));
  }

  function makeToggleItem(all, active, setActive) {
    return (id) => {
      if (active === null) {
        setActive(all.map((x) => x.id).filter((x) => x !== id));
      } else {
        const has = active.includes(id);
        let next = has ? active.filter((x) => x !== id) : [...active, id];
        if (next.length === all.length) next = null;
        setActive(next);
      }
    };
  }

  const dims = [
    { key: 'client', label: 'Cliente', all: clients, active: activeClientIds, setActive: setActiveClientIds, show: allMode && clients.length > 0 },
    { key: 'assignee', label: 'Responsável', all: assignableProfiles, active: activeAssigneeIds, setActive: setActiveAssigneeIds, show: assignableProfiles.length > 0 },
    { key: 'category', label: 'Categoria', all: categories, active: activeCategoryIds, setActive: setActiveCategoryIds, show: categories.length > 0 },
    { key: 'team', label: 'Time', all: teams, active: activeTeamIds, setActive: setActiveTeamIds, show: teams.length > 0 },
  ].filter((d) => d.show);

  const anyActive = dims.some((d) => d.active !== null);

  function clearAll() {
    dims.forEach((d) => d.setActive(null));
    setOpenKey(null);
  }

  if (!dims.length && typeof sortBy === 'undefined') return null;

  return (
    <div className="filter-bar">
      {dims.map((d) => {
        const n = d.active === null ? null : d.active.length;
        const isOn = n !== null;
        return (
          <div className="filter-chip-wrap" key={d.key}>
            <button
              type="button"
              className={`filter-chip${isOn ? ' on' : ''}`}
              onClick={() => toggle(d.key)}
            >
              {d.label}{isOn && <span className="filter-chip-count">{n}</span>}
              <IconChevron />
            </button>
            {openKey === d.key && (
              <>
                <div className="filter-backdrop" onClick={() => setOpenKey(null)} />
                <div className="filter-popover">
                  <div className="filter-popover-head">
                    <button type="button" onClick={() => d.setActive(null)}>Selecionar todos</button>
                    <button type="button" onClick={() => d.setActive([])}>Limpar</button>
                  </div>
                  <div className="filter-popover-list">
                    {d.all.map((item) => {
                      const on = d.active === null || d.active.includes(item.id);
                      const onToggle = makeToggleItem(d.all, d.active, d.setActive);
                      return (
                        <button
                          type="button"
                          key={item.id}
                          className={`filter-popover-item${on ? ' on' : ''}`}
                          onClick={() => onToggle(item.id)}
                        >
                          <span className="filter-check" aria-hidden="true" />
                          {d.key === 'assignee' && (
                            item.avatar_url ? (
                              <img className="avatar avatar-img" style={{ width: 17, height: 17 }} src={item.avatar_url} alt="" />
                            ) : (
                              <span className="avatar" style={{ width: 17, height: 17, fontSize: 8, background: personColorVar(item), color: '#fff' }}>
                                {initials(item.name)}
                              </span>
                            )
                          )}
                          {d.key === 'team' && <span className="team-dot" style={{ background: `var(--team-${(item.slot % 8) + 1})` }} />}
                          {d.key === 'category' && <span className="team-dot" style={{ background: categoryColorVar(item) }} />}
                          <span className="filter-popover-item-name">{item.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        );
      })}
      {typeof sortBy !== 'undefined' && (
        <div className="filter-chip-wrap">
          <button
            type="button"
            className={`filter-chip${sortBy !== 'created' ? ' on' : ''}`}
            onClick={() => toggle('sort')}
          >
            Ordenar
            <IconChevron />
          </button>
          {openKey === 'sort' && (
            <>
              <div className="filter-backdrop" onClick={() => setOpenKey(null)} />
              <div className="filter-popover">
                <div className="filter-popover-list">
                  {SORT_OPTIONS.map((opt) => (
                    <button
                      type="button"
                      key={opt.id}
                      className={`filter-popover-item${sortBy === opt.id ? ' on' : ''}`}
                      onClick={() => { setSortBy(opt.id); setOpenKey(null); }}
                    >
                      <span className="filter-check" aria-hidden="true" />
                      <span className="filter-popover-item-name">{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}
      {anyActive && (
        <button type="button" className="filter-clear-all" onClick={clearAll}>Limpar filtros</button>
      )}
    </div>
  );
}

// opções do botão "Ordenar" dos cards do quadro — padrão (criação), alfabética,
// e por prazo de entrega (crescente/decrescente)
const SORT_OPTIONS = [
  { id: 'created', label: 'Padrão (criação)' },
  { id: 'alpha', label: 'Ordem alfabética (A→Z)' },
  { id: 'date-asc', label: 'Prazo — crescente' },
  { id: 'date-desc', label: 'Prazo — decrescente' },
];
