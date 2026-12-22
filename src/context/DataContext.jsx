import { createContext, useContext, useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from './AuthContext.jsx';

export const DataContext = createContext(null);
const SELECTED_CLIENT_KEY = 'pd_selected_client_id';

export function DataProvider({ children }) {
  const { user, profile, isEditorOrAdmin } = useAuth();

  const [clients, setClients] = useState([]);
  const [clientsLoading, setClientsLoading] = useState(true);
  const [selectedClientId, setSelectedClientIdState] = useState(
    () => localStorage.getItem(SELECTED_CLIENT_KEY) || null
  );
  const [teams, setTeams] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [assignableProfiles, setAssignableProfiles] = useState([]);
  const [tasksLoading, setTasksLoading] = useState(true);
  const [categories, setCategories] = useState([]);
  const [platforms, setPlatforms] = useState([]);
  const [editorialTags, setEditorialTags] = useState([]);

  const setSelectedClientId = useCallback((id) => {
    setSelectedClientIdState(id);
    if (id) localStorage.setItem(SELECTED_CLIENT_KEY, id);
    else localStorage.removeItem(SELECTED_CLIENT_KEY);
  }, []);

  // ---------- clients ----------
  const reloadClients = useCallback(async () => {
    const { data, error } = await supabase.from('clients').select('*').order('name');
    if (!error) setClients(data || []);
    return { data, error };
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setClientsLoading(true);
    reloadClients().then(() => { if (!cancelled) setClientsLoading(false); });

    const channel = supabase
      .channel('clients-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clients' }, () => reloadClients())
      .subscribe();
    return () => { cancelled = true; supabase.removeChannel(channel); };
  }, [user, reloadClients]);

  // pick a default selected client once the list loads ('ALL' — visão de
  // todos os clientes — continua válido mesmo não estando na lista)
  useEffect(() => {
    if (clientsLoading || !clients.length) return;
    const stillValid = selectedClientId === 'ALL' || clients.some((c) => c.id === selectedClientId);
    if (!stillValid) setSelectedClientId(clients[0].id);
  }, [clients, clientsLoading, selectedClientId, setSelectedClientId]);

  // ---------- teams ----------
  // clientId === 'ALL' → sem filtro de cliente (a RLS já limita aos clientes
  // que a pessoa pode ver; junta times de todos eles)
  const reloadTeams = useCallback(async (clientId) => {
    if (!clientId) { setTeams([]); return; }
    let q = supabase.from('teams').select('*').order('slot');
    if (clientId !== 'ALL') q = q.eq('client_id', clientId);
    const { data, error } = await q;
    if (!error) setTeams(data || []);
  }, []);

  useEffect(() => {
    if (!selectedClientId) return;
    reloadTeams(selectedClientId);
    const filter = selectedClientId === 'ALL' ? undefined : `client_id=eq.${selectedClientId}`;
    const channel = supabase
      .channel('teams-changes-' + selectedClientId)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'teams', ...(filter ? { filter } : {}) },
        () => reloadTeams(selectedClientId)
      )
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [selectedClientId, reloadTeams]);

  // ---------- tasks ----------
  const reloadTasks = useCallback(async (clientId) => {
    if (!clientId) { setTasks([]); return; }
    let q = supabase.from('tasks').select('*').order('created_at', { ascending: false });
    if (clientId !== 'ALL') q = q.eq('client_id', clientId);
    const { data, error } = await q;
    if (!error) setTasks(data || []);
  }, []);

  useEffect(() => {
    if (!selectedClientId) { setTasksLoading(false); return; }
    let cancelled = false;
    setTasksLoading(true);
    reloadTasks(selectedClientId).then(() => { if (!cancelled) setTasksLoading(false); });

    const filter = selectedClientId === 'ALL' ? undefined : `client_id=eq.${selectedClientId}`;
    const channel = supabase
      .channel('tasks-changes-' + selectedClientId)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tasks', ...(filter ? { filter } : {}) },
        () => reloadTasks(selectedClientId)
      )
      .subscribe();
    return () => { cancelled = true; supabase.removeChannel(channel); };
  }, [selectedClientId, reloadTasks]);

  // ---------- anexos de todo mundo (agrupados por task_id) ----------
  // usado pela grade/calendário de Conteúdo pra mostrar miniatura sem cada
  // card ter que buscar o próprio anexo. Tem assinatura em tempo real
  // própria (não só quando `tasks` muda) porque subir um anexo não mexe na
  // tabela tasks — sem isso, a miniatura só apareceria depois de alguma
  // outra mudança de demanda "por acaso" disparar um refresh
  const [attachmentsByTask, setAttachmentsByTask] = useState({});
  const reloadAttachmentsByTask = useCallback(async (clientId) => {
    if (!clientId) { setAttachmentsByTask({}); return; }
    let q = supabase.from('task_attachments').select('*').order('created_at');
    if (clientId !== 'ALL') q = q.eq('client_id', clientId);
    const { data, error } = await q;
    if (error) return;
    const grouped = {};
    (data || []).forEach((a) => { (grouped[a.task_id] = grouped[a.task_id] || []).push(a); });
    setAttachmentsByTask(grouped);
  }, []);

  useEffect(() => {
    if (!selectedClientId) { setAttachmentsByTask({}); return; }
    reloadAttachmentsByTask(selectedClientId);
    const filter = selectedClientId === 'ALL' ? undefined : `client_id=eq.${selectedClientId}`;
    const channel = supabase
      .channel('task-attachments-changes-' + selectedClientId)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'task_attachments', ...(filter ? { filter } : {}) },
        () => reloadAttachmentsByTask(selectedClientId)
      )
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [selectedClientId, reloadAttachmentsByTask]);

  // ---------- categorias (globais — mesma lista pra todos os clientes) ----------
  const reloadCategories = useCallback(async () => {
    const { data, error } = await supabase.from('categories').select('*').order('slot');
    if (!error) setCategories(data || []);
    return { data, error };
  }, []);

  useEffect(() => {
    if (!user) return;
    reloadCategories();
    const channel = supabase
      .channel('categories-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, () => reloadCategories())
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [user, reloadCategories]);

  const createCategory = useCallback(async (name) => {
    const slot = categories.length;
    const { error } = await supabase.from('categories').insert({ name, slot });
    if (!error) reloadCategories();
    return { error };
  }, [categories.length, reloadCategories]);

  const renameCategory = useCallback(async (id, name) => {
    const { error } = await supabase.from('categories').update({ name }).eq('id', id);
    if (!error) reloadCategories();
    return { error };
  }, [reloadCategories]);

  const removeCategory = useCallback(async (id) => {
    const { error } = await supabase.from('categories').delete().eq('id', id);
    if (!error) reloadCategories();
    return { error };
  }, [reloadCategories]);

  // ---------- plataformas de publicação (globais — Instagram, LinkedIn, etc.) ----------
  const reloadPlatforms = useCallback(async () => {
    const { data, error } = await supabase.from('platforms').select('*').order('slot');
    if (!error) setPlatforms(data || []);
    return { data, error };
  }, []);

  useEffect(() => {
    if (!user) return;
    reloadPlatforms();
    const channel = supabase
      .channel('platforms-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'platforms' }, () => reloadPlatforms())
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [user, reloadPlatforms]);

  const createPlatform = useCallback(async (name) => {
    const slot = platforms.length;
    const { error } = await supabase.from('platforms').insert({ name, slot });
    if (!error) reloadPlatforms();
    return { error };
  }, [platforms.length, reloadPlatforms]);

  const renamePlatform = useCallback(async (id, name) => {
    const { error } = await supabase.from('platforms').update({ name }).eq('id', id);
    if (!error) reloadPlatforms();
    return { error };
  }, [reloadPlatforms]);

  const removePlatform = useCallback(async (id) => {
    const { error } = await supabase.from('platforms').delete().eq('id', id);
    if (!error) reloadPlatforms();
    return { error };
  }, [reloadPlatforms]);

  // ---------- linha editorial (tags de conteúdo, globais) ----------
  const reloadEditorialTags = useCallback(async () => {
    const { data, error } = await supabase.from('editorial_tags').select('*').order('slot');
    if (!error) setEditorialTags(data || []);
    return { data, error };
  }, []);

  useEffect(() => {
    if (!user) return;
    reloadEditorialTags();
    const channel = supabase
      .channel('editorial_tags-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'editorial_tags' }, () => reloadEditorialTags())
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [user, reloadEditorialTags]);

  const createEditorialTag = useCallback(async (name) => {
    const slot = editorialTags.length;
    const { error } = await supabase.from('editorial_tags').insert({ name, slot });
    if (!error) reloadEditorialTags();
    return { error };
  }, [editorialTags.length, reloadEditorialTags]);

  const renameEditorialTag = useCallback(async (id, name) => {
    const { error } = await supabase.from('editorial_tags').update({ name }).eq('id', id);
    if (!error) reloadEditorialTags();
    return { error };
  }, [reloadEditorialTags]);

  const removeEditorialTag = useCallback(async (id) => {
    const { error } = await supabase.from('editorial_tags').delete().eq('id', id);
    if (!error) reloadEditorialTags();
    return { error };
  }, [reloadEditorialTags]);

  // ---------- assignable profiles (admin + editor) ----------
  const reloadProfiles = useCallback(async () => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .in('role', ['admin', 'editor'])
      .order('name');
    if (!error) setAssignableProfiles(data || []);
  }, []);

  useEffect(() => {
    if (!user) return;
    reloadProfiles();
  }, [user, reloadProfiles]);

  // ---------- mutations ----------
  const createTask = useCallback(
    async (fields) => {
      if (!selectedClientId) return { error: new Error('Nenhum cliente selecionado') };
      // em "Todos os clientes" não dá pra assumir um client_id — quem chama
      // (TaskModal/RequestModal) precisa mandar fields.client_id explícito
      if (selectedClientId === 'ALL' && !fields.client_id) {
        return { error: new Error('Selecione um cliente para essa demanda') };
      }
      const { data, error } = await supabase
        .from('tasks')
        .insert({
          client_id: selectedClientId === 'ALL' ? undefined : selectedClientId,
          created_by: user?.id ?? null,
          ...fields,
        })
        .select()
        .single();
      if (!error) reloadTasks(selectedClientId);
      return { data, error };
    },
    [selectedClientId, user, reloadTasks]
  );

  const updateTask = useCallback(
    async (id, fields) => {
      const { error } = await supabase.from('tasks').update(fields).eq('id', id);
      if (!error) reloadTasks(selectedClientId);
      return { error };
    },
    [selectedClientId, reloadTasks]
  );

  const deleteTask = useCallback(
    async (id) => {
      const { error } = await supabase.from('tasks').delete().eq('id', id);
      if (!error) reloadTasks(selectedClientId);
      return { error };
    },
    [selectedClientId, reloadTasks]
  );

  // arquiva de uma vez só todas as demandas concluídas e ainda não arquivadas
  // (conteúdo fica de fora — é um ambiente separado) — devolve os ids pra
  // dar pra desfazer com unarchiveTasks caso a pessoa se arrependa
  const archiveAllDone = useCallback(async () => {
    if (!selectedClientId) return { data: [], error: new Error('Nenhum cliente selecionado') };
    let q = supabase.from('tasks').select('id').eq('stage', 'done').eq('archived', false).is('content_format', null);
    if (selectedClientId !== 'ALL') q = q.eq('client_id', selectedClientId);
    const { data: rows, error: selErr } = await q;
    if (selErr) return { data: [], error: selErr };
    const ids = (rows || []).map((r) => r.id);
    if (!ids.length) return { data: [], error: null };
    const { error } = await supabase.from('tasks').update({ archived: true }).in('id', ids);
    if (!error) reloadTasks(selectedClientId);
    return { data: ids, error };
  }, [selectedClientId, reloadTasks]);

  const unarchiveTasks = useCallback(
    async (ids) => {
      if (!ids?.length) return { error: null };
      const { error } = await supabase.from('tasks').update({ archived: false }).in('id', ids);
      if (!error) reloadTasks(selectedClientId);
      return { error };
    },
    [selectedClientId, reloadTasks]
  );

  const createTeam = useCallback(
    async (name) => {
      if (!selectedClientId) return { error: new Error('Nenhum cliente selecionado') };
      const slot = teams.length;
      const { error } = await supabase.from('teams').insert({ client_id: selectedClientId, name, slot });
      if (!error) reloadTeams(selectedClientId);
      return { error };
    },
    [selectedClientId, teams.length, reloadTeams]
  );

  const renameTeam = useCallback(
    async (id, name) => {
      const { error } = await supabase.from('teams').update({ name }).eq('id', id);
      if (!error) reloadTeams(selectedClientId);
      return { error };
    },
    [selectedClientId, reloadTeams]
  );

  const removeTeam = useCallback(
    async (id) => {
      const { error } = await supabase.from('teams').delete().eq('id', id);
      if (!error) reloadTeams(selectedClientId);
      return { error };
    },
    [selectedClientId, reloadTeams]
  );

  const createClient = useCallback(async (name) => {
    const slug = name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'cliente';
    const { data, error } = await supabase
      .from('clients')
      .insert({ name, slug: slug + '-' + Math.random().toString(36).slice(2, 6) })
      .select()
      .single();
    if (!error) { await reloadClients(); }
    return { data, error };
  }, [reloadClients]);

  const renameClient = useCallback(async (id, name) => {
    const { error } = await supabase.from('clients').update({ name }).eq('id', id);
    if (!error) reloadClients();
    return { error };
  }, [reloadClients]);

  const removeClient = useCallback(async (id) => {
    const { error } = await supabase.from('clients').delete().eq('id', id);
    if (!error) reloadClients();
    return { error };
  }, [reloadClients]);

  // ---------- anexos ----------
  const listAttachments = useCallback(async (taskId) => {
    const { data, error } = await supabase
      .from('task_attachments')
      .select('*')
      .eq('task_id', taskId)
      .order('created_at');
    return { data: data || [], error };
  }, []);

  const uploadAttachment = useCallback(
    async (clientId, taskId, file) => {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '_');
      const path = `${clientId}/${taskId}/${Date.now()}-${safeName}`;
      const { error: upErr } = await supabase.storage.from('attachments').upload(path, file);
      if (upErr) return { error: upErr };
      const { data, error } = await supabase
        .from('task_attachments')
        .insert({
          task_id: taskId,
          client_id: clientId,
          file_name: file.name,
          storage_path: path,
          size_bytes: file.size,
          content_type: file.type,
          uploaded_by: user?.id ?? null,
        })
        .select()
        .single();
      return { data, error };
    },
    [user]
  );

  const deleteAttachment = useCallback(async (att) => {
    await supabase.storage.from('attachments').remove([att.storage_path]);
    const { error } = await supabase.from('task_attachments').delete().eq('id', att.id);
    return { error };
  }, []);

  const downloadAttachment = useCallback(async (att) => {
    const { data, error } = await supabase.storage.from('attachments').download(att.storage_path);
    if (error) return { error };
    const url = URL.createObjectURL(data);
    const a = document.createElement('a');
    a.href = url;
    a.download = att.file_name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { error: null };
  }, []);

  // url (blob local) pra exibir a imagem de um anexo em tela — o bucket é
  // privado, então precisa baixar o arquivo pra conseguir mostrar; cacheia
  // por anexo pra não baixar de novo toda hora que um card re-renderiza
  const attachmentUrlCache = useRef(new Map());
  const getAttachmentUrl = useCallback(async (att) => {
    if (!att) return null;
    if (attachmentUrlCache.current.has(att.id)) return attachmentUrlCache.current.get(att.id);
    const { data, error } = await supabase.storage.from('attachments').download(att.storage_path);
    if (error || !data) return null;
    const url = URL.createObjectURL(data);
    attachmentUrlCache.current.set(att.id, url);
    return url;
  }, []);

  // ---------- conteúdo (Social Media): histórico de aprovação ----------
  const listFeedback = useCallback(async (taskId) => {
    const { data, error } = await supabase
      .from('task_feedback')
      .select('*')
      .eq('task_id', taskId)
      .order('created_at');
    return { data: data || [], error };
  }, []);

  // versão em lote, pra Mesa de Design — busca o histórico de vários cards
  // de uma vez (um por card seria uma query por card, caro demais num board)
  const listFeedbackForTasks = useCallback(async (taskIds) => {
    if (!taskIds?.length) return { data: [], error: null };
    const { data, error } = await supabase
      .from('task_feedback')
      .select('*')
      .in('task_id', taskIds)
      .order('created_at');
    return { data: data || [], error };
  }, []);

  // aprova ou pede ajuste numa demanda "Em Aprovação" — funciona pro cliente
  // (viewer) também, mesmo ele não tendo permissão de editar tasks; a regra
  // de negócio toda mora na função do banco (submit_content_review)
  const submitContentReview = useCallback(
    async (taskId, action, message) => {
      const { data, error } = await supabase.rpc('submit_content_review', {
        p_task_id: taskId,
        p_action: action,
        p_message: message ?? null,
      });
      if (!error) reloadTasks(selectedClientId);
      return { data, error };
    },
    [selectedClientId, reloadTasks]
  );

  // ---------- comentários (conversa no card, qualquer demanda) ----------
  const listComments = useCallback(async (taskId) => {
    const { data, error } = await supabase
      .from('task_comments')
      .select('*')
      .eq('task_id', taskId)
      .order('created_at');
    return { data: data || [], error };
  }, []);

  const addComment = useCallback(
    async (taskId, message, mentions = []) => {
      const { data, error } = await supabase
        .from('task_comments')
        .insert({
          task_id: taskId,
          author_id: user?.id ?? null,
          author_name: profile?.name ?? 'Alguém',
          message,
          mentions,
        })
        .select()
        .single();
      return { data, error };
    },
    [user, profile]
  );

  const deleteComment = useCallback(async (id) => {
    const { error } = await supabase.from('task_comments').delete().eq('id', id);
    return { error };
  }, []);

  // todas as demandas/conteúdos (de qualquer cliente que a pessoa tenha
  // acesso) onde alguém a @mencionou num comentário — a RLS de task_comments
  // já garante que só vem o que ela pode ver; aqui só filtra pelas que a
  // citam e completa com o título da demanda e o nome do cliente
  const listMyMentions = useCallback(async () => {
    if (!user) return { data: [], error: null };
    const { data: comments, error } = await supabase
      .from('task_comments')
      .select('*')
      .contains('mentions', [user.id])
      .order('created_at', { ascending: false });
    if (error) return { data: [], error };
    const taskIds = [...new Set((comments || []).map((c) => c.task_id))];
    let tasksById = {};
    if (taskIds.length) {
      const { data: tks } = await supabase.from('tasks').select('*').in('id', taskIds);
      (tks || []).forEach((t) => { tasksById[t.id] = t; });
    }
    const clientIds = [...new Set(Object.values(tasksById).map((t) => t.client_id).filter(Boolean))];
    let clientsById = {};
    if (clientIds.length) {
      const { data: cls } = await supabase.from('clients').select('*').in('id', clientIds);
      (cls || []).forEach((c) => { clientsById[c.id] = c; });
    }
    const enriched = (comments || [])
      .map((c) => {
        const t = tasksById[c.task_id] || null;
        return { ...c, task: t, client: t ? clientsById[t.client_id] || null : null };
      })
      .filter((c) => c.task); // demanda pode ter sido excluída desde então
    return { data: enriched, error: null };
  }, [user]);

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) || null,
    [clients, selectedClientId]
  );

  const value = {
    clients,
    clientsLoading,
    selectedClient,
    selectedClientId,
    setSelectedClientId,
    teams,
    tasks,
    tasksLoading,
    assignableProfiles,
    canWrite: isEditorOrAdmin,
    createTask,
    updateTask,
    deleteTask,
    archiveAllDone,
    unarchiveTasks,
    createTeam,
    renameTeam,
    removeTeam,
    createClient,
    renameClient,
    removeClient,
    reloadProfiles,
    listAttachments,
    uploadAttachment,
    deleteAttachment,
    downloadAttachment,
    getAttachmentUrl,
    attachmentsByTask,
    listFeedback,
    listFeedbackForTasks,
    submitContentReview,
    listComments,
    addComment,
    deleteComment,
    listMyMentions,
    categories,
    createCategory,
    renameCategory,
    removeCategory,
    platforms,
    createPlatform,
    renamePlatform,
    removePlatform,
    editorialTags,
    createEditorialTag,
    renameEditorialTag,
    removeEditorialTag,
  };

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData precisa estar dentro de <DataProvider>');
  return ctx;
}
