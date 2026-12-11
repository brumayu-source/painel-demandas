import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from './AuthContext.jsx';

const PresenceContext = createContext(null);

// Quem está online agora, em tempo real — usa o recurso de "presence" do
// Supabase Realtime (um canal compartilhado onde cada aba aberta "se marca
// presente" e escuta quem mais está). Não precisa de tabela nem heartbeat
// manual: o próprio servidor detecta quando alguém fecha a aba/perde conexão
// e remove dali, então a bolinha acende/apaga na hora, como no Slack.
export function PresenceProvider({ children }) {
  const { user } = useAuth();
  const [onlineIds, setOnlineIds] = useState(() => new Set());

  useEffect(() => {
    if (!user?.id) { setOnlineIds(new Set()); return; }

    const channel = supabase.channel('online-users', {
      config: { presence: { key: user.id } },
    });

    channel.on('presence', { event: 'sync' }, () => {
      setOnlineIds(new Set(Object.keys(channel.presenceState())));
    });

    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') channel.track({ online_at: new Date().toISOString() });
    });

    return () => { supabase.removeChannel(channel); };
  }, [user?.id]);

  const value = { onlineIds, isOnline: (id) => Boolean(id) && onlineIds.has(id) };
  return <PresenceContext.Provider value={value}>{children}</PresenceContext.Provider>;
}

export function usePresence() {
  const ctx = useContext(PresenceContext);
  if (!ctx) throw new Error('usePresence precisa estar dentro de <PresenceProvider>');
  return ctx;
}
