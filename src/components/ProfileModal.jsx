import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '../lib/supabase.js';
import { useData } from '../context/DataContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { usePresence } from '../context/PresenceContext.jsx';
import { initials, personColorVar, fmtDateLong } from '../lib/format.js';
import { IconCamera } from './icons.jsx';

const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5MB — mesmo limite do bucket no Supabase

// Aba de perfil de uma pessoa: estatísticas de demandas, pontualidade e um
// feed de atividade recente (comentários + conclusões). Quem vê o próprio
// perfil também pode trocar a foto; o de outras pessoas é só leitura — fica
// acessível a partir do rodapé da sidebar (perfil próprio) ou da lista de
// usuários em Administração (perfil de qualquer um, pra admins).
export default function ProfileModal({ profileId, onClose }) {
  const { clients } = useData();
  const { user, reloadProfile } = useAuth();
  const toast = useToast();
  const { isOnline } = usePresence();
  const isOwn = profileId === user?.id;

  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [activity, setActivity] = useState([]);
  const [activityLoading, setActivityLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setProfileLoading(true);
    supabase.from('profiles').select('*').eq('id', profileId).maybeSingle().then(({ data, error }) => {
      if (cancelled) return;
      if (error) toast('Não foi possível carregar o perfil: ' + error.message);
      setProfile(data);
      setProfileLoading(false);
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId]);

  useEffect(() => {
    let cancelled = false;
    setStatsLoading(true);
    supabase
      .from('tasks')
      .select('stage, due_date, completed_at, archived, client_id')
      .eq('assignee_id', profileId)
      .is('content_format', null)
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) { setStatsLoading(false); return; }
        const today = new Date().toISOString().slice(0, 10);
        const items = data || [];
        const done = items.filter((t) => t.stage === 'done');
        const inProgress = items.filter((t) => t.stage !== 'done' && !t.archived);
        const overdue = inProgress.filter((t) => t.due_date && t.due_date < today);
        const doneWithDue = done.filter((t) => t.due_date && t.completed_at);
        const onTime = doneWithDue.filter((t) => t.completed_at.slice(0, 10) <= t.due_date);
        const byClient = {};
        done.forEach((t) => { byClient[t.client_id] = (byClient[t.client_id] || 0) + 1; });
        setStats({
          doneCount: done.length,
          inProgressCount: inProgress.length,
          overdueCount: overdue.length,
          punctualityPct: doneWithDue.length ? Math.round((onTime.length / doneWithDue.length) * 100) : null,
          doneWithDueCount: doneWithDue.length,
          byClient,
        });
        setStatsLoading(false);
      });
    return () => { cancelled = true; };
  }, [profileId]);

  useEffect(() => {
    let cancelled = false;
    setActivityLoading(true);
    Promise.all([
      supabase
        .from('task_comments')
        .select('id, message, created_at, tasks(title)')
        .eq('author_id', profileId)
        .order('created_at', { ascending: false })
        .limit(12),
      supabase
        .from('tasks')
        .select('id, title, completed_at')
        .eq('assignee_id', profileId)
        .eq('stage', 'done')
        .is('content_format', null)
        .order('completed_at', { ascending: false })
        .limit(12),
    ]).then(([commentsRes, doneRes]) => {
      if (cancelled) return;
      const events = [
        ...(commentsRes.data || []).map((c) => ({ type: 'comment', at: c.created_at, taskTitle: c.tasks?.title || 'uma demanda' })),
        ...(doneRes.data || []).map((t) => ({ type: 'done', at: t.completed_at, taskTitle: t.title })),
      ]
        .filter((e) => e.at)
        .sort((a, b) => (a.at < b.at ? 1 : -1))
        .slice(0, 15);
      setActivity(events);
      setActivityLoading(false);
    });
    return () => { cancelled = true; };
  }, [profileId]);

  async function handleAvatarChange(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_AVATAR_BYTES) { toast('Imagem muito grande (máx. 5MB).'); return; }
    setUploading(true);
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
    const path = `${user.id}/avatar.${ext}`;
    const { error: upErr } = await supabase.storage.from('avatars').upload(path, file, { upsert: true });
    if (upErr) { setUploading(false); toast('Não foi possível enviar a foto: ' + upErr.message); return; }
    const { data: pub } = supabase.storage.from('avatars').getPublicUrl(path);
    const url = `${pub.publicUrl}?t=${Date.now()}`;
    const { error } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', user.id);
    setUploading(false);
    if (error) { toast('Não foi possível salvar a foto: ' + error.message); return; }
    setProfile((prev) => (prev ? { ...prev, avatar_url: url } : prev));
    reloadProfile();
    toast('Foto atualizada.');
  }

  const clientName = (id) => clients.find((c) => c.id === id)?.name || 'sem cliente';
  const topClients = stats ? Object.entries(stats.byClient).sort((a, b) => b[1] - a[1]).slice(0, 3) : [];

  // usa um portal pro <body> — o ProfileModal é aberto tanto de dentro da
  // sidebar (perfil próprio) quanto de dentro da tabela de usuários em
  // Administração; sem o portal, o modal herdava a cor de texto clara do
  // fundo escuro da sidebar (ou ficava preso no stacking/scroll daquele
  // container), deixando "Perfil" e o nome com aparência "lavada"/rosada
  // quando aberto a partir dali. Renderizando direto no body ele sempre fica
  // isolado do contexto de onde foi chamado.
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal profile-modal">
        <div className="modal-head">
          <h2>Perfil</h2>
          <button className="modal-close" onClick={onClose} aria-label="Fechar">&times;</button>
        </div>
        <div className="modal-body">
          {profileLoading || !profile ? (
            <div className="empty-mini">Carregando perfil…</div>
          ) : (
            <>
              <div className="profile-head">
                <div className="profile-avatar-wrap">
                  {profile.avatar_url ? (
                    <img className="profile-avatar-xl-img" src={profile.avatar_url} alt="" />
                  ) : (
                    <span className="avatar xl" style={{ background: personColorVar(profile), color: '#fff' }}>
                      {initials(profile.name)}
                    </span>
                  )}
                  {isOnline(profile.id) && <span className="presence-dot presence-dot-xl" />}
                  {isOwn && (
                    <label className="profile-avatar-edit" title="Trocar foto">
                      <IconCamera />
                      <input type="file" accept="image/png,image/jpeg,image/webp" style={{ display: 'none' }} onChange={handleAvatarChange} disabled={uploading} />
                    </label>
                  )}
                </div>
                <div className="profile-head-text">
                  <h3>{profile.name}</h3>
                  <div className="profile-role-pill">{roleLabel(profile.role)}</div>
                  <div className="profile-email">{profile.email}</div>
                </div>
              </div>

              {statsLoading ? (
                <div className="empty-mini">Carregando estatísticas…</div>
              ) : stats && (
                <>
                  <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', marginBottom: 16 }}>
                    <div className="stat-tile">
                      <div className="label">Concluídas</div>
                      <div className="value good">{stats.doneCount}</div>
                    </div>
                    <div className="stat-tile">
                      <div className="label">Em andamento</div>
                      <div className="value">{stats.inProgressCount}</div>
                    </div>
                    <div className="stat-tile">
                      <div className="label">Atrasadas</div>
                      <div className={`value${stats.overdueCount ? ' crit' : ''}`}>{stats.overdueCount}</div>
                    </div>
                  </div>

                  {stats.punctualityPct !== null && (
                    <div className="panel-card">
                      <h2>Pontualidade</h2>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                        <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 26, fontWeight: 650, color: 'var(--good)' }}>{stats.punctualityPct}%</span>
                        <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                          entregues no prazo ({stats.doneWithDueCount} demanda{stats.doneWithDueCount === 1 ? '' : 's'} com prazo definido)
                        </span>
                      </div>
                    </div>
                  )}

                  {topClients.length > 0 && (
                    <div className="panel-card">
                      <h2>Mais entregas para</h2>
                      <div className="client-chip-list">
                        {topClients.map(([id, count]) => (
                          <span className="client-chip" key={id} style={{ cursor: 'default' }}>{clientName(id)} · {count}</span>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              <div className="panel-card">
                <h2>Atividade recente</h2>
                {activityLoading ? (
                  <div className="empty-mini">Carregando…</div>
                ) : activity.length === 0 ? (
                  <div className="empty-mini">Nenhuma atividade ainda.</div>
                ) : (
                  activity.map((ev, i) => (
                    <div className="history-item" key={i}>
                      <span className="dot" style={{ background: ev.type === 'done' ? 'var(--good)' : 'var(--accent)' }} />
                      <span className="t">{ev.type === 'done' ? `Concluiu "${ev.taskTitle}"` : `Comentou em "${ev.taskTitle}"`}</span>
                      <span className="when">{fmtDateLong(ev.at)}</span>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          <div className="modal-actions" style={{ justifyContent: 'flex-end' }}>
            <button className="btn btn-ghost" onClick={onClose}>Fechar</button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

function roleLabel(role) {
  if (role === 'admin') return 'admin';
  if (role === 'editor') return 'editor';
  if (role === 'contador') return 'contador';
  return 'visualização';
}
