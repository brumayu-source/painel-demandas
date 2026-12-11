import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from './AuthContext.jsx';

const MessagesContext = createContext(null);

// Mensagens diretas (1:1) entre as pessoas do time. Pensado pra já suportar
// grupos/canais depois em cima da mesma base (tabelas conversations /
// conversation_members / messages no Supabase) — por enquanto a única forma
// de abrir uma conversa é clicando no avatar de alguém na lista de
// Responsável da sidebar.
export function MessagesProvider({ children }) {
  const { user } = useAuth();
  const [conversations, setConversations] = useState([]); // [{ id, otherId, lastReadAt }]
  const [unreadByOtherId, setUnreadByOtherId] = useState({});
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [activeOtherId, setActiveOtherId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [sending, setSending] = useState(false);

  const conversationsRef = useRef(conversations);
  const activeConversationIdRef = useRef(activeConversationId);
  conversationsRef.current = conversations;
  activeConversationIdRef.current = activeConversationId;

  const markRead = useCallback(async (conversationId) => {
    if (!user?.id || !conversationId) return;
    const now = new Date().toISOString();
    await supabase.from('conversation_members').update({ last_read_at: now }).eq('conversation_id', conversationId).eq('profile_id', user.id);
    setConversations((prev) => prev.map((c) => (c.id === conversationId ? { ...c, lastReadAt: now } : c)));
    const conv = conversationsRef.current.find((c) => c.id === conversationId);
    if (conv?.otherId) setUnreadByOtherId((prev) => ({ ...prev, [conv.otherId]: 0 }));
  }, [user?.id]);

  const reloadConversations = useCallback(async () => {
    if (!user?.id) { setConversations([]); setUnreadByOtherId({}); return; }
    const { data: mine } = await supabase.from('conversation_members').select('conversation_id, last_read_at').eq('profile_id', user.id);
    const ids = (mine || []).map((m) => m.conversation_id);
    if (ids.length === 0) { setConversations([]); setUnreadByOtherId({}); return; }
    const lastReadById = {};
    (mine || []).forEach((m) => { lastReadById[m.conversation_id] = m.last_read_at; });

    const [{ data: convos }, { data: members }, { data: msgs }] = await Promise.all([
      supabase.from('conversations').select('id, type').in('id', ids),
      supabase.from('conversation_members').select('conversation_id, profile_id').in('conversation_id', ids),
      supabase.from('messages').select('conversation_id, created_at').in('conversation_id', ids),
    ]);

    const otherByConv = {};
    (members || []).forEach((m) => {
      if (m.profile_id !== user.id) otherByConv[m.conversation_id] = m.profile_id;
    });

    const list = (convos || [])
      .filter((c) => c.type === 'dm')
      .map((c) => ({ id: c.id, otherId: otherByConv[c.id], lastReadAt: lastReadById[c.id] || null }));
    setConversations(list);

    const unread = {};
    (msgs || []).forEach((m) => {
      const conv = list.find((c) => c.id === m.conversation_id);
      if (!conv || !conv.otherId) return;
      const readAt = conv.lastReadAt;
      if (!readAt || m.created_at > readAt) {
        unread[conv.otherId] = (unread[conv.otherId] || 0) + 1;
      }
    });
    setUnreadByOtherId(unread);
  }, [user?.id]);

  useEffect(() => { reloadConversations(); }, [reloadConversations]);

  // tempo real: qualquer mensagem nova — se for da conversa aberta, entra na
  // tela na hora; se for de outra conversa minha, soma no contador de não
  // lidas daquela pessoa; se for de uma conversa que eu ainda não conhecia
  // (alguém me chamou pela primeira vez), recarrega a lista
  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase
      .channel('messages-changes')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const row = payload.new;
        if (row.conversation_id === activeConversationIdRef.current) {
          setMessages((prev) => (prev.some((m) => m.id === row.id) ? prev : [...prev, row]));
          if (row.sender_id !== user.id) markRead(row.conversation_id);
          return;
        }
        const conv = conversationsRef.current.find((c) => c.id === row.conversation_id);
        if (conv) {
          if (conv.otherId && row.sender_id !== user.id) {
            setUnreadByOtherId((prev) => ({ ...prev, [conv.otherId]: (prev[conv.otherId] || 0) + 1 }));
          }
        } else {
          reloadConversations();
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user?.id, markRead, reloadConversations]);

  async function openWithUser(otherId) {
    if (!user?.id || !otherId) return;
    const { data: convId, error } = await supabase.rpc('get_or_create_dm', { other_id: otherId });
    if (error || !convId) return;
    setActiveConversationId(convId);
    setActiveOtherId(otherId);
    setMessages([]);
    const { data } = await supabase
      .from('messages')
      .select('id, conversation_id, sender_id, content, created_at')
      .eq('conversation_id', convId)
      .order('created_at', { ascending: true });
    setMessages(data || []);
    if (!conversationsRef.current.some((c) => c.id === convId)) {
      setConversations((prev) => [...prev, { id: convId, otherId, lastReadAt: null }]);
    }
    markRead(convId);
  }

  function closeChat() {
    setActiveConversationId(null);
    setActiveOtherId(null);
    setMessages([]);
  }

  async function sendMessage(content) {
    const text = content.trim();
    if (!text || !activeConversationId || !user?.id) return;
    setSending(true);
    const { error } = await supabase.from('messages').insert({ conversation_id: activeConversationId, sender_id: user.id, content: text });
    setSending(false);
    return error;
  }

  const value = {
    activeConversationId, activeOtherId, messages, sending,
    hasUnread: (otherId) => Boolean(unreadByOtherId[otherId]),
    unreadCount: (otherId) => unreadByOtherId[otherId] || 0,
    openWithUser, closeChat, sendMessage,
  };
  return <MessagesContext.Provider value={value}>{children}</MessagesContext.Provider>;
}

export function useMessages() {
  const ctx = useContext(MessagesContext);
  if (!ctx) throw new Error('useMessages precisa estar dentro de <MessagesProvider>');
  return ctx;
}
