import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase.js';
import { useToast } from '../context/ToastContext.jsx';
import { calcMes, cfgOf, defRegime, norm, num, regimeDe, round2 } from './fiscalCalc.js';

// Camada de dados do módulo Fiscal. Tudo é filtrado por owner_id (a dona dos dados);
// quem pode ler/escrever é decidido pelo banco (RLS), não por este arquivo.

export const T = {
  settings: 'fiscal_settings',
  years: 'fiscal_years',
  clientes: 'fiscal_clientes',
  months: 'fiscal_months',
  notas: 'fiscal_notas',
};

const EMPTY = { settings: null, years: {}, clientes: [], months: {}, notas: [] };
export const mkey = (year, month) => `${year}-${month}`;

export function matchCliente(clientes, nome) {
  const k = norm(nome);
  if (!k) return null;
  return clientes.find((c) => norm(c.nome) === k) || null;
}

const orNull = (v) => {
  if (v === '' || v === null || v === undefined) return null;
  const n = parseFloat(v);
  return Number.isFinite(n) ? round2(n) : null;
};

export function useFiscal(ownerId, canEdit) {
  const toast = useToast();
  const [data, setData] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(0);
  const [savedAt, setSavedAt] = useState(null);
  const ref = useRef(EMPTY);

  const commit = useCallback((fn) => {
    const next = fn(ref.current);
    ref.current = next;
    setData(next);
    return next;
  }, []);

  const reload = useCallback(async () => {
    if (!ownerId) return;
    const q = (t) => supabase.from(t).select('*').eq('owner_id', ownerId);
    const [s, y, c, m, n] = await Promise.all([
      q(T.settings).maybeSingle(),
      q(T.years),
      q(T.clientes).order('nome'),
      q(T.months),
      q(T.notas).order('posicao').order('created_at'),
    ]);
    const err = [s, y, c, m, n].find((r) => r.error)?.error;
    if (err) {
      toast('Não foi possível carregar o Fiscal: ' + err.message);
      setLoading(false);
      return;
    }
    let settings = s.data;
    let years = y.data || [];
    let clientes = c.data || [];

    // primeiro acesso da dona: cria as configurações e já deixa os dois clientes de hoje cadastrados
    if (!settings && canEdit) {
      const ins = await supabase.from(T.settings).insert({ owner_id: ownerId }).select().single();
      if (ins.error) {
        toast('Não foi possível iniciar o Fiscal: ' + ins.error.message);
        setLoading(false);
        return;
      }
      settings = ins.data;
      if (!clientes.length) {
        const seed = await supabase.from(T.clientes).insert([
          { owner_id: ownerId, nome: 'Gera Vale', regime: 'presumido' },
          { owner_id: ownerId, nome: 'B-Pet', regime: 'presumido' },
        ]).select();
        clientes = (seed.data || []).sort((a, b) => a.nome.localeCompare(b.nome));
      }
      if (!years.length) {
        const yr = new Date().getFullYear();
        const r = defRegime(yr);
        const yi = await supabase.from(T.years).insert({ owner_id: ownerId, year: yr, regime_s1: r, regime_s2: r }).select();
        years = yi.data || [];
      }
    }

    commit(() => ({
      settings,
      years: Object.fromEntries(years.map((r) => [r.year, r])),
      clientes,
      months: Object.fromEntries((m.data || []).map((r) => [mkey(r.year, r.month), r])),
      notas: n.data || [],
    }));
    setLoading(false);
  }, [ownerId, canEdit, toast, commit]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload();
  }, [reload]);

  // executa uma gravação; se falhar, avisa e recarrega do banco para não ficar mostrando algo que não foi salvo
  const run = useCallback(async (op) => {
    setPending((p) => p + 1);
    let error = null;
    try {
      ({ error } = await op());
    } catch (e) {
      error = e;
    }
    setPending((p) => p - 1);
    if (error) {
      toast('Não foi possível salvar: ' + (error.message || 'erro desconhecido'));
      await reload();
      return false;
    }
    setSavedAt(Date.now());
    return true;
  }, [toast, reload]);

  // ---------- configurações ----------
  const updateSettings = useCallback((patch) => {
    const prev = ref.current.settings;
    if (!prev) return Promise.resolve(false);
    const payload = {};
    const next = { ...prev };
    if (patch.cfg) { next.cfg = { ...prev.cfg, ...patch.cfg }; payload.cfg = next.cfg; }
    for (const k of ['honorario_tradicional', 'honorario_hibrido']) {
      if (k in patch) { next[k] = patch[k]; payload[k] = patch[k]; }
    }
    commit((d) => ({ ...d, settings: next }));
    return run(() => supabase.from(T.settings).update(payload).eq('owner_id', ownerId));
  }, [ownerId, commit, run]);

  // ---------- anos / regime ----------
  const setYear = useCallback((year, patch = {}) => {
    const prev = ref.current.years[year] || { owner_id: ownerId, year, regime_s1: defRegime(year), regime_s2: defRegime(year) };
    const row = { ...prev, ...patch };
    commit((d) => ({ ...d, years: { ...d.years, [year]: row } }));
    return run(() => supabase.from(T.years).upsert(
      { owner_id: ownerId, year, regime_s1: row.regime_s1, regime_s2: row.regime_s2 },
      { onConflict: 'owner_id,year' },
    ));
  }, [ownerId, commit, run]);

  const removeYear = useCallback((year) => {
    commit((d) => {
      const months = { ...d.months };
      for (const k of Object.keys(months)) if (months[k].year === year) delete months[k];
      const years = { ...d.years };
      delete years[year];
      return { ...d, years, months, notas: d.notas.filter((n) => n.year !== year) };
    });
    return run(async () => {
      for (const t of [T.notas, T.months, T.years]) {
        const { error } = await supabase.from(t).delete().eq('owner_id', ownerId).eq('year', year);
        if (error) return { error };
      }
      return { error: null };
    });
  }, [ownerId, commit, run]);

  // ---------- meses ----------
  const patchMonth = useCallback((year, mi, patch) => {
    const month = mi + 1;
    const k = mkey(year, month);
    const prev = ref.current.months[k] || { owner_id: ownerId, year, month };
    commit((d) => ({ ...d, months: { ...d.months, [k]: { ...prev, ...patch } } }));
    return run(() => supabase.from(T.months).upsert(
      { owner_id: ownerId, year, month, ...patch },
      { onConflict: 'owner_id,year,month' },
    ));
  }, [ownerId, commit, run]);

  // recalcula DAS e IBS/CBS do mês a partir das notas (e preenche o DARF fixo se estiver vazio)
  const autoFill = useCallback((year, mi) => {
    const d = ref.current;
    const notas = d.notas.filter((n) => n.year === year && n.month === mi + 1);
    const month = d.months[mkey(year, mi + 1)] || {};
    const reg = regimeDe(year, mi, d.years[year]);
    const cfg = cfgOf(d.settings);
    const c = calcMes(notas, reg, month.credito, cfg);
    if (c.base <= 0) return Promise.resolve(true);
    return patchMonth(year, mi, {
      simples: round2(c.das),
      darf: month.darf !== null && month.darf !== undefined ? month.darf : num(cfg.darfFixo),
      ibscbs: reg === 'hibrido' ? round2(c.ibscbs) : null,
    });
  }, [patchMonth]);

  // ---------- notas ----------
  const addNota = useCallback(async (year, mi) => {
    const list = ref.current.notas.filter((n) => n.year === year && n.month === mi + 1);
    const posicao = list.length ? Math.max(...list.map((n) => n.posicao || 0)) + 1 : 0;
    setPending((p) => p + 1);
    const { data: row, error } = await supabase.from(T.notas)
      .insert({ owner_id: ownerId, year, month: mi + 1, valor: 0, cliente: '', posicao })
      .select().single();
    setPending((p) => p - 1);
    if (error) { toast('Não foi possível adicionar a nota: ' + error.message); return null; }
    commit((d) => ({ ...d, notas: [...d.notas, row] }));
    setSavedAt(Date.now());
    return row;
  }, [ownerId, toast, commit]);

  const updateNota = useCallback(async (id, patch) => {
    const cur = ref.current.notas.find((n) => n.id === id);
    if (!cur) return false;
    const p = { ...patch };
    if ('cliente' in patch) p.cliente_id = matchCliente(ref.current.clientes, patch.cliente)?.id ?? null;
    commit((d) => ({ ...d, notas: d.notas.map((n) => (n.id === id ? { ...n, ...p } : n)) }));
    const ok = await run(() => supabase.from(T.notas).update(p).eq('id', id));
    if (ok && 'valor' in patch) await autoFill(cur.year, cur.month - 1);
    return ok;
  }, [commit, run, autoFill]);

  const removeNota = useCallback(async (id) => {
    const cur = ref.current.notas.find((n) => n.id === id);
    if (!cur) return false;
    commit((d) => ({ ...d, notas: d.notas.filter((n) => n.id !== id) }));
    const ok = await run(() => supabase.from(T.notas).delete().eq('id', id));
    if (ok) await autoFill(cur.year, cur.month - 1);
    return ok;
  }, [commit, run, autoFill]);

  // ---------- clientes ----------
  const addCliente = useCallback(async (nome, regime = 'outro') => {
    const n = String(nome || '').trim();
    if (!n) return null;
    if (matchCliente(ref.current.clientes, n)) { toast('Esse cliente já está cadastrado.'); return null; }
    setPending((p) => p + 1);
    const { data: row, error } = await supabase.from(T.clientes).insert({ owner_id: ownerId, nome: n, regime }).select().single();
    setPending((p) => p - 1);
    if (error) { toast('Não foi possível cadastrar o cliente: ' + error.message); return null; }
    commit((d) => ({ ...d, clientes: [...d.clientes, row].sort((a, b) => a.nome.localeCompare(b.nome)) }));
    setSavedAt(Date.now());
    return row;
  }, [ownerId, toast, commit]);

  const updateCliente = useCallback((id, patch) => {
    commit((d) => ({ ...d, clientes: d.clientes.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
    return run(() => supabase.from(T.clientes).update(patch).eq('id', id));
  }, [commit, run]);

  const removeCliente = useCallback((id) => {
    commit((d) => ({
      ...d,
      clientes: d.clientes.filter((c) => c.id !== id),
      notas: d.notas.map((n) => (n.cliente_id === id ? { ...n, cliente_id: null } : n)),
    }));
    return run(() => supabase.from(T.clientes).delete().eq('id', id));
  }, [commit, run]);

  // ---------- importar do painel fiscal antigo (arquivo único) ----------
  const importLegacy = useCallback(async (raw, { overwrite = false } = {}) => {
    let st;
    try {
      st = typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch {
      return { error: 'O texto colado não é um JSON válido. Use o botão "Exportar dados" do painel antigo.' };
    }
    if (!st || typeof st.years !== 'object' || st.years === null) {
      return { error: 'Não encontrei anos nesse arquivo. Use o botão "Exportar dados" do painel antigo.' };
    }
    const cur = ref.current;
    const anos = Object.keys(st.years).map(Number).filter((y) => Number.isFinite(y) && y >= 2000 && y <= 2100);
    if (!anos.length) return { error: 'Nenhum ano válido encontrado no arquivo.' };

    const temDados = (y) => cur.notas.some((n) => n.year === y) || Object.values(cur.months).some((m) => m.year === y);
    const conflito = anos.filter(temDados);
    if (conflito.length && !overwrite) return { conflict: conflito };

    setPending((p) => p + 1);
    try {
      // clientes novos (nomes que aparecem nas notas e ainda não estão cadastrados)
      const nomes = new Map();
      for (const y of anos) {
        for (const m of Object.values(st.years[y]?.months || {})) {
          for (const nota of m?.notas || []) {
            const nome = String(nota?.n || '').trim();
            if (nome && !nomes.has(norm(nome))) nomes.set(norm(nome), nome);
          }
        }
      }
      let clientes = [...cur.clientes];
      const novos = [...nomes.entries()].filter(([k]) => !clientes.some((c) => norm(c.nome) === k)).map(([, nome]) => ({ owner_id: ownerId, nome, regime: 'outro' }));
      if (novos.length) {
        const r = await supabase.from(T.clientes).insert(novos).select();
        if (r.error) throw r.error;
        clientes = [...clientes, ...(r.data || [])];
      }

      let totalNotas = 0;
      for (const y of anos) {
        const yd = st.years[y] || {};
        const rg = yd.regime || {};
        const r1 = rg.s1 === 'hibrido' ? 'hibrido' : rg.s1 === 'tradicional' ? 'tradicional' : defRegime(y);
        const r2 = rg.s2 === 'hibrido' ? 'hibrido' : rg.s2 === 'tradicional' ? 'tradicional' : defRegime(y);
        let r = await supabase.from(T.years).upsert({ owner_id: ownerId, year: y, regime_s1: r1, regime_s2: r2 }, { onConflict: 'owner_id,year' });
        if (r.error) throw r.error;
        r = await supabase.from(T.notas).delete().eq('owner_id', ownerId).eq('year', y);
        if (r.error) throw r.error;

        const notasRows = [];
        const monthRows = [];
        for (let mi = 0; mi < 12; mi++) {
          const m = yd.months?.[mi] ?? yd.months?.[String(mi)];
          if (!m) continue;
          (m.notas || []).forEach((nota, i) => {
            const v = num(nota?.v);
            const nome = String(nota?.n || '').trim();
            if (v <= 0 && !nome) return;
            notasRows.push({
              owner_id: ownerId, year: y, month: mi + 1, valor: round2(v), cliente: nome,
              cliente_id: matchCliente(clientes, nome)?.id ?? null, posicao: i,
            });
          });
          const row = { owner_id: ownerId, year: y, month: mi + 1, simples: orNull(m.simples), darf: orNull(m.darf), ibscbs: orNull(m.ibscbs), credito: orNull(m.credito) };
          if (row.simples !== null || row.darf !== null || row.ibscbs !== null || row.credito !== null || (m.notas || []).length) monthRows.push(row);
        }
        for (let i = 0; i < notasRows.length; i += 200) {
          const ins = await supabase.from(T.notas).insert(notasRows.slice(i, i + 200));
          if (ins.error) throw ins.error;
        }
        if (monthRows.length) {
          const up = await supabase.from(T.months).upsert(monthRows, { onConflict: 'owner_id,year,month' });
          if (up.error) throw up.error;
        }
        totalNotas += notasRows.length;
      }

      // alíquotas: só aproveita as do painel antigo se as de cá ainda estão no padrão
      if (st.cfg && cur.settings && !Object.keys(cur.settings.cfg || {}).length) {
        const cfg = {};
        for (const k of ['aliqDas', 'shareDas', 'cbs', 'ibs', 'modo']) if (st.cfg[k] !== undefined) cfg[k] = st.cfg[k];
        if (Object.keys(cfg).length) {
          const up = await supabase.from(T.settings).update({ cfg }).eq('owner_id', ownerId);
          if (up.error) throw up.error;
        }
      }
      await reload();
      setSavedAt(Date.now());
      return { ok: true, anos, notas: totalNotas, clientesNovos: novos.length };
    } catch (e) {
      await reload();
      return { error: 'Não consegui importar: ' + (e?.message || 'erro desconhecido') };
    } finally {
      setPending((p) => p - 1);
    }
  }, [ownerId, reload]);

  const exportBackup = useCallback(() => JSON.stringify({ exportado_em: new Date().toISOString(), ...ref.current }, null, 2), []);

  return {
    data, loading, pending, savedAt, canEdit, reload,
    updateSettings, setYear, removeYear, patchMonth, autoFill,
    addNota, updateNota, removeNota,
    addCliente, updateCliente, removeCliente,
    importLegacy, exportBackup,
  };
}
