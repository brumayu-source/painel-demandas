import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { useData } from '../context/DataContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { usePresence } from '../context/PresenceContext.jsx';
import { useMessages } from '../context/MessagesContext.jsx';
import { useMentions } from '../context/MentionsContext.jsx';
import { IconBoard, IconList, IconChart, IconGear, IconChevron, IconSignOut, IconClose, IconInbox, IconArchive, IconContent, IconAt, IconSun, IconMoon, IconFiscal, IconPalette } from './icons.jsx';
import { initials, personColorVar } from '../lib/format.js';
import ProfileModal from './ProfileModal.jsx';

export default function Sidebar({
  view, setView,
  setActiveClientIds,
  onNewTask, open, onClose,
}) {
  const { profile, role, isAdmin, canWrite, signOut } = useAuth();
  const { clients, selectedClient, selectedClientId, setSelectedClientId, tasks, assignableProfiles, teams } = useData();
  const { theme, toggleTheme } = useTheme();
  const { isOnline } = usePresence();
  const { openWithUser, unreadCount } = useMessages();
  const { unreadCount: mentionsUnread } = useMentions();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const allMode = selectedClientId === 'ALL';

  // conteúdo (social media) é um ambiente separado das demandas — não entra
  // nas contagens de responsável/arquivadas daqui. Os filtros de time,
  // cliente e categoria ficaram só na barra de filtros do topo (FilterBar),
  // que já cobre as mesmas dimensões sem duplicar essa lista aqui.
  const demandas = tasks.filter((t) => !t.content_format);

  const solicitacoesCount = demandas.filter((t) => t.stage === 'solicitado').length;
  const archivedCount = demandas.filter((t) => t.archived).length;
  const conteudoCount = tasks.filter((t) => t.content_format && t.stage === 'aprovacao' && !t.archived).length;
  // Mesa de Design: mesma conta de "aguardando aprovação" que as outras
  // áreas usam no badge do menu — conteúdo em aprovação do design + demanda
  // do time Design parada em "Aprovação"
  const designTeamIds = teams.filter((t) => t.name.trim().toLowerCase() === 'design').map((t) => t.id);
  const designCount = tasks.filter((t) => !t.archived && (
    (t.content_format && t.stage === 'aprovacao_design')
    || (!t.content_format && t.team_id && designTeamIds.includes(t.team_id) && t.stage === 'aprovacao')
  )).length;

  return (
    <div id="sidebar" className={open ? 'mobile-open' : ''}>
      <div className="brand">
        <img src="/brand-mark.png" alt="umê" className="brand-mark" />
        <div className="brand-text">
          <div className="brand-title">umê</div>
          <div className="brand-sub">painel de demandas</div>
        </div>
        <button className="sidebar-close-btn" onClick={onClose} aria-label="Fechar menu">
          <IconClose />
        </button>
      </div>

      {clients.length > 0 && (
        <div className="client-switcher">
          <button className="client-switcher-btn" onClick={() => setSwitcherOpen((v) => !v)}>
            <span style={{ flex: '1 1 auto', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {allMode ? 'Todos os clientes' : selectedClient?.name || 'Selecione um cliente'}
            </span>
            <IconChevron />
          </button>
          {switcherOpen && (
            <div className="client-switcher-list">
              {clients.length > 1 && (
                <button
                  className={`client-switcher-item${allMode ? ' active' : ''}`}
                  onClick={() => { setSelectedClientId('ALL'); setActiveClientIds?.(null); setSwitcherOpen(false); }}
                >
                  Todos os clientes
                </button>
              )}
              {clients.map((c) => (
                <button
                  key={c.id}
                  className={`client-switcher-item${c.id === selectedClientId ? ' active' : ''}`}
                  onClick={() => { setSelectedClientId(c.id); setActiveClientIds?.(null); setSwitcherOpen(false); }}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <button className="side-btn-new" disabled={!canWrite} onClick={() => { onNewTask(); onClose?.(); }}>
        + Nova demanda
      </button>

      <nav className="side-nav">
        <NavItem active={view === 'board'} onClick={() => { setView('board'); onClose?.(); }} icon={<IconBoard />} label="Quadro"
          count={demandas.filter((t) => t.stage !== 'done').length} />
        <NavItem active={view === 'list'} onClick={() => { setView('list'); onClose?.(); }} icon={<IconList />} label="Lista" count={demandas.length} />
        <NavItem active={view === 'overview'} onClick={() => { setView('overview'); onClose?.(); }} icon={<IconChart />} label="Painel" />
        <NavItem active={view === 'conteudo'} onClick={() => { setView('conteudo'); onClose?.(); }} icon={<IconContent />} label="Conteúdo"
          count={conteudoCount} />
        <NavItem active={view === 'design'} onClick={() => { setView('design'); onClose?.(); }} icon={<IconPalette />} label="Design"
          count={designCount} />
        <NavItem active={view === 'solicitacoes'} onClick={() => { setView('solicitacoes'); onClose?.(); }} icon={<IconInbox />} label="Solicitações"
          count={solicitacoesCount} />
        <NavItem active={view === 'mentions'} onClick={() => { setView('mentions'); onClose?.(); }} icon={<IconAt />} label="Menções"
          count={mentionsUnread > 0 ? mentionsUnread : null} unread />
        <NavItem active={view === 'archived'} onClick={() => { setView('archived'); onClose?.(); }} icon={<IconArchive />} label="Arquivadas"
          count={archivedCount} />
        {isAdmin && (
          <NavItem active={view === 'fiscal'} onClick={() => { setView('fiscal'); onClose?.(); }} icon={<IconFiscal />} label="Fiscal" />
        )}
        {isAdmin && (
          <NavItem active={view === 'admin'} onClick={() => { setView('admin'); onClose?.(); }} icon={<IconGear />} label="Administração" />
        )}
      </nav>

      {/* Responsável é a lista de conversas, estilo Slack: clicar em
          qualquer parte da linha (nome, foto, espaço vazio) abre o chat 1:1
          com a pessoa. O filtro por responsável já existe na FilterBar (barra
          de filtros no topo), então essa lista aqui não filtra mais nada. */}
      <div className="side-section-label">Responsável</div>
      <div className="team-filter-list">
        {assignableProfiles.map((p) => {
          const unread = unreadCount(p.id);
          return (
            <button
              key={p.id}
              type="button"
              className="team-filter-item"
              title={`Conversar com ${p.name}`}
              onClick={() => openWithUser(p.id)}
            >
              <span className="avatar-wrap">
                {p.avatar_url ? (
                  <img className="avatar avatar-img" style={{ width: 18, height: 18 }} src={p.avatar_url} alt="" />
                ) : (
                  <span className="avatar" style={{ width: 18, height: 18, fontSize: 8.5, background: personColorVar(p), color: '#fff' }}>{initials(p.name)}</span>
                )}
                {isOnline(p.id) && <span className="presence-dot presence-dot-sm" />}
              </span>
              <span className="tname">{p.name}</span>
              {unread > 0 && (
                <span className="tcount mono tcount-unread" title={`${unread} mensagem${unread > 1 ? 's' : ''} não lida${unread > 1 ? 's' : ''}`}>
                  {unread}
                </span>
              )}
            </button>
          );
        })}
        {assignableProfiles.length === 0 && <div className="empty-mini" style={{ padding: '6px 10px' }}>Ninguém ainda.</div>}
      </div>

      <div className="side-footer">
        <button type="button" className="side-whoami side-whoami-btn" onClick={() => setProfileOpen(true)}>
          {profile?.avatar_url ? (
            <img className="side-whoami-avatar" src={profile.avatar_url} alt="" />
          ) : (
            <span className="avatar" style={{ width: 20, height: 20, fontSize: 9, background: personColorVar(profile), color: '#fff' }}>
              {initials(profile?.name)}
            </span>
          )}
          <span>{profile?.name} · {roleLabel(role)}</span>
        </button>
        <button className="side-theme-toggle" onClick={toggleTheme}>
          {theme === 'dark' ? <IconMoon /> : <IconSun />}
          {theme === 'dark' ? 'Modo escuro' : 'Modo claro'}
        </button>
        <button className="side-signout" onClick={signOut}><IconSignOut /> Sair</button>
      </div>
      {profileOpen && profile?.id && <ProfileModal profileId={profile.id} onClose={() => setProfileOpen(false)} />}
    </div>
  );
}

function roleLabel(role) {
  if (role === 'admin') return 'admin';
  if (role === 'editor') return 'editor';
  if (role === 'contador') return 'contador';
  return 'visualização';
}

function NavItem({ active, onClick, icon, label, count, unread }) {
  return (
    <button className={`side-link${active ? ' active' : ''}`} onClick={onClick}>
      {icon}
      <span>{label}</span>
      {count != null && <span className={`count mono${unread ? ' tcount-unread' : ''}`}>{count}</span>}
    </button>
  );
}
