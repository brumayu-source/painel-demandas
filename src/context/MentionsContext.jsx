import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from './AuthContext.jsx';

const MentionsContext = createContext(null);

// Caixa de entrada de @menções — comentários de qualquer demanda/conteúdo
// (de qualquer cliente) em que você foi citada. Cada menção é marcada como
// lida individualmente, só quando você abre aquele card específico — abrir
// a aba "Menções" inteira não marca tudo de uma vez. Por isso guarda quem
// já viu em task_comments.read_by, um array por comentário, no mesmo
// padrão que a própria coluna mentions já usa (ver mark_mention_read no
// banco). Atualiza sozinho em tempo real: chega uma @menção nova com o app
// aberto, o contador soma na hora, sem precisar sair e voltar na aba.
export function MentionsProvider({ children }) {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!user?.id) { setItems([]); setLoading(false); return; }
    setLoading(true);
    const { data: comments, error } = await supabase
      .from('task_comments')
      .select('*')
      .contains('mentions', [user.id])
      .order('created_at', { ascending: false });
    if (error) { setLoading(false); return; }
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
    setItems(enriched);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => { reload(); }, [reload]);

  // tempo real: qualquer comentário novo (ou editado, inclusive por
  // mark_mention_read) entra na conta na hora se te mencionar; não dá pra
  // filtrar "array contém" direto na assinatura do realtime, então o filtro
  // é feito aqui. Em DELETE só tira da lista local — não precisa nem saber
  // se mencionava, só sumir se estava ali.
  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase
      .channel('mentions-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'task_comments' }, (payload) => {
        if (payload.eventType === 'DELETE') {
          const oldId = payload.old?.id;
          if (oldId) setItems((prev) => prev.filter((c) => c.id !== oldId));
          return;
        }
        const row = payload.new;
        if (row && Array.isArray(row.mentions) && row.mentions.includes(user.id)) reload();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user?.id, reload]);

  const isUnread = useCallback((c) => !(c?.read_by || []).includes(user?.id), [user?.id]);

  // marca só essa menção como lida (não mexe nas outras) — a função do
  // banco já garante que só quem foi citado consegue marcar a própria
  // leitura, sem dar acesso geral de UPDATE em task_comments
  const markRead = useCallback(async (commentId) => {
    if (!user?.id || !commentId) return;
    setItems((prev) => prev.map((c) => (
      c.id === commentId && !(c.read_by || []).includes(user.id)
        ? { ...c, read_by: [...(c.read_by || []), user.id] }
        : c
    )));
    await supabase.rpc('mark_mention_read', { p_comment_id: commentId });
  }, [user?.id]);

  const unreadCount = items.filter(isUnread).length;

  const value = { items, loading, reload, markRead, isUnread, unreadCount };
  return <MentionsContext.Provider value={value}>{children}</MentionsContext.Provider>;
}

export function useMentions() {
  const ctx = useContext(MentionsContext);
  if (!ctx) throw new Error('useMentions precisa estar dentro de <MentionsProvider>');
  return ctx;
}
