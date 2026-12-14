import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { supabase } from '../lib/supabase.js';
import { mkey, useFiscal } from '../lib/useFiscal.js';
import {
  FAIXAS, MESES, REGIMES_CLIENTE, aproveitaCredito, calcMes, cfgOf, comparar, defRegime, fmt, honOf,
  honorarioDoMes, mesAtivo, notaCalc, num, pendenciasMes, regimeClienteLabel, regimeDe,
} from '../lib/fiscalCalc.js';
import { NumInput, Seg, StatusChip } from '../components/fiscal/ui.jsx';
import FiscalProjecao from '../components/fiscal/FiscalProjecao.jsx';
import FiscalCalc from '../components/fiscal/FiscalCalc.jsx';

// Fiscal: painel de impostos do Simples Nacional. Visível só para a dona (admin) e para a
// contadora que ela liberar — a regra de quem enxerga o quê está no banco (RLS), não aqui.
export default function FiscalView() {
  const { user, role } = useAuth();
  const isContador = role === 'contador';
  const [share, setShare] = useState(undefined);
  const [ownerName, setOwnerName] = useState('');

  useEffect(() => {
    if (!isContador || !user) return undefined;
    let alive = true;
    (async () => {
      const { data: rows } = await supabase.from('fiscal_shares').select('*').eq('contador_id', user.id);
      const s = rows?.[0] || null;
      if (!alive) return;
      setShare(s);
      if (s) {
        const { data: p } = await supabase.from('profiles').select('name').eq('id', s.owner_id).maybeSingle();
        if (alive) setOwnerName(p?.name || '');
      }
    })();
    return () => { alive = false; };
  }, [isContador, user]);

  if (isContador) {
    if (share === undefined) return <div className="fx-msg">Carregando…</div>;
    if (!share) return <div className="fx-msg">Você ainda não tem acesso a nenhum Fiscal. Peça para quem te convidou liberar o acesso.</div>;
    return <Workspace ownerId={share.owner_id} canEdit={share.can_edit} isContador ownerName={ownerName} />;
  }
  if (role !== 'admin' || !user) return <div className="fx-msg">Sem acesso.</div>;
  return <Workspace ownerId={user.id} canEdit isContador={false} ownerName="" />;
}

const TABS = [
  { id: 'painel', label: 'Painel' },
  { id: 'projecao', label: 'Projeção' },
  { id: 'calc', label: 'Calculadora' },
  { id: 'ajustes', label: 'Ajustes' },
];

function Workspace({ ownerId, canEdit, isContador, ownerName }) {
  const f = useFiscal(ownerId, canEdit);
  const { data, loading } = f;
  const [tab, setTab] = useState('painel');
  const [yearSel, setYearSel] = useState(null);
  const [open, setOpen] = useState(() => new Set());

  const cfg = useMemo(() => cfgOf(data.settings), [data.settings]);
  const hon = useMemo(() => honOf(data.settings), [data.settings]);
  const years = useMemo(() => Object.keys(data.years).map(Number).sort((a, b) => a - b), [data.years]);
  const curYear = new Date().getFullYear();
  const year = yearSel && years.includes(yearSel) ? yearSel : years.includes(curYear) ? curYear : years[years.length - 1];
  const clientesById = useMemo(() => Object.fromEntries(data.clientes.map((c) => [c.id, c])), [data.clientes]);

  const meses = useMemo(() => {
    if (year === undefined) return [];
    return MESES.map((_, mi) => {
      const notas = data.notas.filter((n) => n.year === year && n.month === mi + 1);
      const row = data.months[mkey(year, mi + 1)] || null;
      const reg = regimeDe(year, mi, data.years[year]);
      const c = calcMes(notas, reg, row?.credito, cfg);
      const ativo = mesAtivo(notas, row);
      const honorario = ativo ? honorarioDoMes(row, reg, data.settings) : 0;
      const pend = pendenciasMes({ notas, monthRow: row, reg, settings: data.settings, visao: isContador ? 'contadora' : 'dona' });
      return {
        mi, notas, row, reg, c, ativo, honorario, pend,
        fat: notas.reduce((s, n) => s + num(n.valor), 0),
        das: num(row?.simples), darf: num(row?.darf), ibs: num(row?.ibscbs),
      };
    });
  }, [year, data, cfg, isContador]);

  if (loading) return <div className="fx-msg">Carregando o Fiscal…</div>;

  if (!years.length) {
    return (
      <div className="fx">
        <div className="fx-msg-box">
          {canEdit ? (
            <>
              <p>Ainda não há nenhum ano criado.</p>
              <button type="button" className="btn btn-primary" onClick={() => f.setYear(curYear)}>Criar {curYear}</button>
            </>
          ) : <p>Ainda não há dados para mostrar.</p>}
        </div>
      </div>
    );
  }

  const totals = meses.reduce((t, m) => ({
    base: t.base + m.c.base, das: t.das + m.das, darf: t.darf + m.darf, ibs: t.ibs + m.ibs,
    cred: t.cred + m.c.cred, hon: t.hon + m.honorario,
    anyH: t.anyH || m.reg === 'hibrido',
    p: {
      semEmissao: t.p.semEmissao + m.pend.semEmissao, semEnvio: t.p.semEnvio + m.pend.semEnvio, guias: t.p.guias + m.pend.guias,
      receber: t.p.receber + m.pend.receber, conferir: t.p.conferir + m.pend.conferir,
    },
  }), { base: 0, das: 0, darf: 0, ibs: 0, cred: 0, hon: 0, anyH: false, p: { semEmissao: 0, semEnvio: 0, guias: 0, receber: 0, conferir: 0 } });

  const recentes = (() => {
    for (let i = 11; i >= 0; i--) {
      const vals = meses[i].notas.map((n) => num(n.valor)).filter((v) => v > 0);
      if (vals.length) return [...new Set(vals)].slice(0, 5);
    }
    return [];
  })();

  async function novoAno() {
    const next = (years[years.length - 1] || curYear) + 1;
    await f.setYear(next);
    setYearSel(next);
  }

  async function trocarRegime(key, val) {
    await f.setYear(year, { [key]: val });
    const range = key === 'regime_s1' ? [0, 6] : [6, 12];
    for (let mi = range[0]; mi < range[1]; mi++) await f.autoFill(year, mi);
  }

  return (
    <div className="fx">
      <datalist id="fx-clientes">
        {data.clientes.map((c) => <option key={c.id} value={c.nome} />)}
      </datalist>

      <div className="fx-head">
        <div className="fx-who">{isContador ? `Fiscal · ${ownerName || 'cliente'}` : 'Fiscal'}</div>
        <div className="fx-head-right">
          {isContador && <span className="fx-pill">{canEdit ? 'Contadora · pode editar' : 'Contadora · somente leitura'}</span>}
          <span className="fx-save" aria-live="polite">{f.pending > 0 ? 'salvando…' : f.savedAt ? 'salvo ✓' : ''}</span>
        </div>
      </div>

      <div className="fx-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab !== 'ajustes' && (
        <div className="fx-years">
          {years.map((y) => (
            <button key={y} type="button" className={`fx-year${y === year ? ' on' : ''}`} onClick={() => setYearSel(y)}>{y}</button>
          ))}
          {canEdit && <button type="button" className="fx-year add" onClick={novoAno}>+ ano</button>}
        </div>
      )}

      {tab === 'painel' && (
        <>
          <Pendencias p={totals.p} isContador={isContador} />
          <Resumo year={year} totals={totals} />
          <RegimeCard year={year} row={data.years[year]} canEdit={canEdit} onChange={trocarRegime} onGoAjustes={() => setTab('ajustes')} />
          <AlertaFaixa fat={totals.base} />
          <div className="fx-sec-title">Meses de {year}</div>
          {meses.map((m) => (
            <MesCard
              key={m.mi}
              m={m}
              year={year}
              f={f}
              cfg={cfg}
              hon={hon}
              canEdit={canEdit}
              isContador={isContador}
              clientesById={clientesById}
              open={open.has(m.mi)}
              onToggle={() => setOpen((s) => { const n = new Set(s); if (n.has(m.mi)) n.delete(m.mi); else n.add(m.mi); return n; })}
            />
          ))}
          {canEdit && year !== undefined && !isContador && (
            <div className="fx-danger-zone">
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  if (window.confirm(`Apagar o ano ${year} inteiro (notas, guias e status)? Isso não dá para desfazer.`)) f.removeYear(year);
                }}
              >
                Apagar o ano {year}
              </button>
            </div>
          )}
        </>
      )}

      {tab === 'projecao' && <FiscalProjecao year={year} data={data} cfg={cfg} />}
      {tab === 'calc' && <FiscalCalc year={year} cfg={cfg} yearFat={totals.base} recentes={recentes} />}
      {tab === 'ajustes' && <Ajustes f={f} data={data} cfg={cfg} canEdit={canEdit} isContador={isContador} />}
    </div>
  );
}

/* ---------- blocos do painel ---------- */

function Pendencias({ p, isContador }) {
  const itens = isContador
    ? [
      [p.receber, 'nota(s) enviada(s) aguardando você marcar como recebida'],
      [p.conferir, 'nota(s) recebida(s) para conferir'],
    ]
    : [
      [p.semEmissao, 'nota(s) sem emissão marcada'],
      [p.semEnvio, 'nota(s) emitida(s) ainda não enviada(s) à contabilidade'],
      [p.guias, 'guia(s) e honorário a pagar'],
    ];
  const abertos = itens.filter(([n]) => n > 0);
  return (
    <div className={`fx-pend${abertos.length ? '' : ' ok'}`}>
      <div className="fx-pend-title">{abertos.length ? 'Pendências' : 'Tudo em dia'}</div>
      {abertos.map(([n, txt]) => <div key={txt} className="fx-pend-item"><strong>{n}</strong> {txt}</div>)}
    </div>
  );
}

function Resumo({ year, totals }) {
  return (
    <div className="fx-grid2">
      <div className="fx-card wide">
        <div className="fx-label">Total faturado {year}</div>
        <div className="fx-val">{fmt(totals.base)}</div>
      </div>
      <div className="fx-card">
        <div className="fx-label">Simples Nacional</div>
        <div className="fx-val neg">{totals.das > 0 ? fmt(totals.das) : '—'}</div>
        <div className="fx-sub">no ano</div>
      </div>
      <div className="fx-card">
        <div className="fx-label">DARF</div>
        <div className="fx-val warn">{totals.darf > 0 ? fmt(totals.darf) : '—'}</div>
        <div className="fx-sub">retido no ano</div>
      </div>
      {totals.anyH && (
        <div className="fx-card wide">
          <div className="fx-label">IBS/CBS por fora do DAS</div>
          <div className="fx-val acc">{totals.ibs > 0 ? fmt(totals.ibs) : '—'}</div>
          <div className="fx-sub">recolhido no ano{totals.cred > 0 ? ` · crédito de compras ${fmt(totals.cred)}` : ''}</div>
        </div>
      )}
      <div className="fx-card wide">
        <div className="fx-label">Honorário contábil {year}</div>
        <div className="fx-val">{totals.hon > 0 ? fmt(totals.hon) : '—'}</div>
        <div className="fx-sub">meses com notas ou guias · R$ 350 no tradicional, R$ 550 no híbrido (ajustável)</div>
      </div>
    </div>
  );
}

function RegimeCard({ year, row, canEdit, onChange, onGoAjustes }) {
  if (year < 2027) {
    return (
      <div className="fx-panel">
        <div className="fx-sec-title">Regime tributário</div>
        <p className="fx-note">{year} é ano de transição: o cálculo é o do Simples de sempre (DAS). O regime híbrido vale a partir de 2027.</p>
      </div>
    );
  }
  const r = { regime_s1: row?.regime_s1 || defRegime(year), regime_s2: row?.regime_s2 || defRegime(year) };
  const opts = [{ id: 'tradicional', label: 'Tradicional' }, { id: 'hibrido', label: 'Híbrido' }];
  return (
    <div className="fx-panel">
      <div className="fx-panel-head">
        <div className="fx-sec-title">Regime tributário {year}</div>
        <button type="button" className="fx-link" onClick={onGoAjustes}>ajustar alíquotas</button>
      </div>
      <div className="fx-sem"><span>1º semestre (jan–jun)</span><Seg value={r.regime_s1} onChange={(v) => onChange('regime_s1', v)} options={opts} disabled={!canEdit} /></div>
      <div className="fx-sem"><span>2º semestre (jul–dez)</span><Seg value={r.regime_s2} onChange={(v) => onChange('regime_s2', v)} options={opts} disabled={!canEdit} /></div>
      <p className="fx-note"><strong>Híbrido:</strong> continua no Simples, mas IBS e CBS saem do DAS e são pagos por fora, somados à nota. <strong>Tradicional:</strong> tudo dentro do DAS.</p>
      <p className="fx-note">A opção é por semestre, no Portal do Simples Nacional. A janela do 1º semestre de 2027 fechou em 30/10/2026; a do 2º semestre é de 1 a 31/03/2027. Confirme com a contabilidade qual regime está valendo de fato.</p>
    </div>
  );
}

function AlertaFaixa({ fat }) {
  const L = FAIXAS[0].max;
  const pct = Math.min((fat / L) * 100, 100);
  const resta = Math.max(L - fat, 0);
  const tone = pct < 70 ? 'green' : pct < 90 ? 'yellow' : 'red';
  let title, body;
  if (fat < L * 0.7) {
    title = 'Na 1ª faixa — alíquota 6%';
    body = <>Faltam <strong>{fmt(resta)}</strong> para mudar de faixa. Ao ultrapassar R$ 180 mil a alíquota sobe para ~9–11%, <strong>sem retroatividade</strong>.</>;
  } else if (fat < L) {
    title = 'Atenção — perto do limite da 1ª faixa';
    body = <>Faltam apenas <strong>{fmt(resta)}</strong>. Ao ultrapassar, a alíquota sobe para ~9–11%, <strong>sem cobrança retroativa</strong>.</>;
  } else if (fat < 360000) {
    title = 'Na 2ª faixa agora (~9–11%)';
    body = <>Faltam <strong>{fmt(360000 - fat)}</strong> para o limite de ME (R$ 360 mil).</>;
  } else {
    title = 'Próximo do limite de ME';
    body = <>O faturamento se aproxima de R$ 360 mil. Fale com a contabilidade.</>;
  }
  return (
    <div className={`fx-alert ${tone}`}>
      <div className="fx-alert-title">{title}</div>
      <div className="fx-alert-body">{body}</div>
      <div className="fx-progress-labels"><span>{fmt(fat)}</span><span>R$ 180.000</span></div>
      <div className="fx-progress"><div className={`fx-progress-fill ${tone}`} style={{ width: `${pct.toFixed(1)}%` }} /></div>
      <div className="fx-progress-pct">{pct.toFixed(0)}% do limite da 1ª faixa (conta só o ano civil; o limite real usa os últimos 12 meses)</div>
    </div>
  );
}

/* ---------- cartão de um mês ---------- */

function MesCard({ m, year, f, cfg, hon, canEdit, isContador, clientesById, open, onToggle }) {
  const [cmpOpen, setCmpOpen] = useState(false);
  const { mi, notas, row, reg, pend } = m;
  const H = reg === 'hibrido';
  const guias = m.das + m.ibs + m.darf;
  const chipCont = { disabled: !isContador || !canEdit, hint: isContador ? 'Somente leitura' : 'Só a contadora marca' };
  const { ae, sh } = (() => {
    const a = num(cfg.aliqDas) / 100;
    return { ae: a, sh: num(cfg.shareDas) / 100 };
  })();

  const cmp = notas.some((n) => num(n.valor) > 0)
    ? comparar({ notas, clientesById, credito: row?.credito, cfg, hon })
    : null;

  return (
    <div className={`fx-month${open ? ' open' : ''}`}>
      <button type="button" className="fx-m-head" onClick={onToggle} aria-expanded={open}>
        <span className="fx-m-name">{MESES[mi]}</span>
        <span className="fx-m-badges">
          {m.fat > 0 && <span className="fx-badge">{fmt(m.fat)}</span>}
          {guias > 0 && <span className="fx-badge soft">guias {fmt(guias)}</span>}
          {row?.conferido_em && <span className="fx-badge good">conferido</span>}
          {pend.total > 0 && <span className="fx-badge warn">{pend.total} {pend.total === 1 ? 'pendência' : 'pendências'}</span>}
        </span>
        <span className="fx-chev" aria-hidden="true">{open ? '▾' : '▸'}</span>
      </button>

      {open && (
        <div className="fx-m-body">
          <div className="fx-sec-title">Notas fiscais</div>
          {notas.length === 0 && <p className="fx-note">Nenhuma nota ainda.</p>}
          {notas.map((n, i) => {
            const cli = n.cliente_id ? clientesById[n.cliente_id] : null;
            const v = num(n.valor);
            const calc = v > 0 ? notaCalc(v, reg, ae, sh, cfg) : null;
            return (
              <div className="fx-nota" key={n.id}>
                <div className="fx-nota-top">
                  <span className="fx-idx">{i + 1}</span>
                  <NumInput className="fx-in-val" value={n.valor} placeholder="0,00" disabled={!canEdit} ariaLabel={`Valor da nota ${i + 1}`} onCommit={(val) => f.updateNota(n.id, { valor: val ?? 0 })} />
                  <input
                    className="fx-in fx-in-name"
                    list="fx-clientes"
                    defaultValue={n.cliente}
                    key={`${n.id}-${n.cliente}`}
                    placeholder="cliente"
                    disabled={!canEdit}
                    aria-label={`Cliente da nota ${i + 1}`}
                    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                    onBlur={(e) => { const nome = e.target.value.trim(); if (nome !== n.cliente) f.updateNota(n.id, { cliente: nome }); }}
                  />
                  {canEdit && <button type="button" className="fx-x" aria-label={`Remover nota ${i + 1}`} onClick={() => f.removeNota(n.id)}>✕</button>}
                </div>
                {(cli || calc) && (
                  <div className="fx-nota-meta">
                    {cli && <span className={`fx-tag${aproveitaCredito(cli.regime) ? ' cred' : ''}`}>{regimeClienteLabel(cli.regime)}</span>}
                    {calc && <span>DAS {fmt(calc.das)}{H ? ` · IBS/CBS ${fmt(calc.ibs)}` : ''}</span>}
                  </div>
                )}
                <div className="fx-chips">
                  <StatusChip label="NF emitida" value={n.emitida_em} disabled={!canEdit} hint="Somente leitura" onChange={(val) => f.updateNota(n.id, { emitida_em: val })} />
                  <StatusChip label="Enviada à contabilidade" value={n.enviada_em} disabled={!canEdit} hint="Somente leitura" onChange={(val) => f.updateNota(n.id, { enviada_em: val })} />
                  <StatusChip label="Recebida" kind="ts" value={n.recebida_em} {...chipCont} onChange={(val) => f.updateNota(n.id, { recebida_em: val })} />
                  <StatusChip label="Conferida" kind="ts" value={n.conferida_em} {...chipCont} onChange={(val) => f.updateNota(n.id, { conferida_em: val })} />
                </div>
              </div>
            );
          })}
          {canEdit && <button type="button" className="btn btn-secondary fx-add" onClick={() => f.addNota(year, mi)}>+ Nota</button>}

          <div className="fx-sec-title">Guias e honorário</div>
          <GuiaRow label="DAS (Simples)" value={row?.simples} disabled={!canEdit} onCommit={(v) => f.patchMonth(year, mi, { simples: v })}
            paid={row?.das_pago_em} onPaid={(v) => f.patchMonth(year, mi, { das_pago_em: v })} />
          {H && (
            <GuiaRow label="IBS/CBS por fora" value={row?.ibscbs} disabled={!canEdit} onCommit={(v) => f.patchMonth(year, mi, { ibscbs: v })}
              paid={row?.ibscbs_pago_em} onPaid={(v) => f.patchMonth(year, mi, { ibscbs_pago_em: v })} />
          )}
          {H && (
            <div className="fx-guia">
              <span className="fx-guia-l">Crédito de compras<small>abate o IBS/CBS a pagar</small></span>
              <NumInput value={row?.credito} placeholder="0,00" disabled={!canEdit} ariaLabel="Crédito de compras" onCommit={(v) => { f.patchMonth(year, mi, { credito: v }).then(() => f.autoFill(year, mi)); }} />
              <span />
            </div>
          )}
          <GuiaRow label="DARF" value={row?.darf} disabled={!canEdit} onCommit={(v) => f.patchMonth(year, mi, { darf: v })}
            paid={row?.darf_pago_em} onPaid={(v) => f.patchMonth(year, mi, { darf_pago_em: v })} />
          <GuiaRow label="Honorário contábil" sub={`padrão ${H ? 'híbrido' : 'tradicional'}: ${fmt(hon[reg])}`} value={row?.honorario} placeholder={String(hon[reg])} disabled={!canEdit}
            onCommit={(v) => f.patchMonth(year, mi, { honorario: v })} paid={row?.honorario_pago_em} onPaid={(v) => f.patchMonth(year, mi, { honorario_pago_em: v })} />

          <div className="fx-chips" style={{ marginTop: 10 }}>
            <StatusChip label="Mês conferido" kind="ts" value={row?.conferido_em} {...chipCont} onChange={(val) => f.patchMonth(year, mi, { conferido_em: val })} />
          </div>

          {cmp && (
            <div className="fx-cmpbox">
              <button type="button" className="fx-link" onClick={() => setCmpOpen((o) => !o)}>
                {cmpOpen ? 'esconder' : 'Vale a pena o híbrido neste mês?'}
              </button>
              {cmpOpen && (
                <>
                  <div className="fx-row"><span>DAS menor no híbrido</span><span className="pos">+ {fmt(cmp.economiaDas)}</span></div>
                  <div className="fx-row"><span>Honorário a mais ({hon.hibrido} − {hon.tradicional})</span><span className="neg">− {fmt(cmp.difHon)}</span></div>
                  <div className="fx-row"><span>Crédito de compras (você digita)</span><span>{fmt(cmp.cred)}</span></div>
                  <div className="fx-row strong"><span>Saldo do mês no híbrido</span><span className={cmp.saldo >= 0 ? 'pos' : 'neg'}>{cmp.saldo >= 0 ? '+ ' : '− '}{fmt(Math.abs(cmp.saldo))}</span></div>
                  {cmp.empateCompras > 0 && (
                    <p className="fx-note">Para empatar, seriam cerca de {fmt(cmp.empateCompras)} por mês em compras com IBS/CBS destacado na nota. Fornecedores MEI não destacam IBS/CBS, então em geral não ajudam aqui.</p>
                  )}
                  {cmp.valorRegular > 0 && (
                    <p className="fx-note">
                      Clientes no lucro presumido ou real ({fmt(cmp.valorRegular)} das notas) tomam {fmt(cmp.cliCredH)} de crédito no híbrido, contra {fmt(cmp.cliCredT)} no tradicional.
                      Mesmo assim, com o mesmo preço, o custo líquido deles fica em {fmt(cmp.cliLiqH)} no híbrido e {fmt(cmp.cliLiqT)} no tradicional. O híbrido protege a relação com quem exige crédito cheio; não gera ganho sozinho.
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function GuiaRow({ label, sub, value, placeholder = '0,00', disabled, onCommit, paid, onPaid }) {
  return (
    <div className="fx-guia">
      <span className="fx-guia-l">{label}{sub && <small>{sub}</small>}</span>
      <NumInput value={value} placeholder={placeholder} disabled={disabled} ariaLabel={label} onCommit={onCommit} />
      <StatusChip label="Paga" value={paid} disabled={disabled} hint="Somente leitura" onChange={onPaid} />
    </div>
  );
}

/* ---------- ajustes ---------- */

function Ajustes({ f, data, cfg, canEdit, isContador }) {
  const [novo, setNovo] = useState({ nome: '', regime: 'outro' });
  const [txt, setTxt] = useState('');
  const [msg, setMsg] = useState(null);
  const [conflict, setConflict] = useState(null);
  const s = data.settings;

  const cfgInput = (k, label, hint) => (
    <div className="fx-field">
      <label>{label}</label>
      <NumInput value={cfg[k]} disabled={!canEdit} ariaLabel={label} onCommit={(v) => v !== null && f.updateSettings({ cfg: { [k]: v } })} />
      <small>{hint}</small>
    </div>
  );

  async function importar(overwrite) {
    setMsg(null);
    const r = await f.importLegacy(txt, { overwrite });
    if (r.conflict) { setConflict(r.conflict); return; }
    setConflict(null);
    if (r.error) setMsg({ erro: true, texto: r.error });
    else {
      setMsg({ texto: `Importado: ${r.anos.join(', ')} · ${r.notas} nota(s)${r.clientesNovos ? ` · ${r.clientesNovos} cliente(s) novo(s) cadastrado(s) (defina o regime de cada um abaixo)` : ''}.` });
      setTxt('');
    }
  }

  function baixarBackup() {
    const blob = new Blob([f.exportBackup()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `fiscal-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="fx-ajustes">
      <div className="fx-panel">
        <div className="fx-sec-title">Honorário contábil (por mês)</div>
        <div className="fx-grid2">
          <div className="fx-field">
            <label>Regime atual (tradicional)</label>
            <NumInput value={s?.honorario_tradicional} disabled={!canEdit} ariaLabel="Honorário no regime tradicional" onCommit={(v) => v !== null && f.updateSettings({ honorario_tradicional: v })} />
          </div>
          <div className="fx-field">
            <label>Regime híbrido</label>
            <NumInput value={s?.honorario_hibrido} disabled={!canEdit} ariaLabel="Honorário no regime híbrido" onCommit={(v) => v !== null && f.updateSettings({ honorario_hibrido: v })} />
          </div>
        </div>
        <p className="fx-note">Vale para os meses que têm notas ou guias. Em cada mês dá para trocar o valor (por exemplo, um mês sem cobrança).</p>
      </div>

      <div className="fx-panel">
        <div className="fx-sec-title">Alíquotas</div>
        <div className="fx-grid2">
          {cfgInput('aliqDas', 'Alíquota do DAS (%)', '1ª faixa: 6%')}
          {cfgInput('shareDas', 'IBS+CBS dentro do DAS (%)', '1ª faixa 15,60 · 2ª 17,10 · 3ª e 4ª 16,60')}
          {cfgInput('cbs', 'CBS (%)', '2027: 10,4 (referência 10,5 − 0,1)')}
          {cfgInput('ibs', 'IBS (%)', '2027 e 2028: 0,1')}
          {cfgInput('darfFixo', 'DARF mensal (R$)', 'preenchido automático no mês')}
        </div>
        <div className="fx-field" style={{ marginTop: 10 }}>
          <label>Os valores que digito nas notas</label>
          <Seg
            value={cfg.modo === 'total' ? 'total' : 'servico'}
            disabled={!canEdit}
            onChange={(v) => f.updateSettings({ cfg: { modo: v } })}
            options={[{ id: 'servico', label: 'Valor do serviço' }, { id: 'total', label: 'Já com IBS/CBS' }]}
          />
          <small>No híbrido, o IBS/CBS aparece somado por cima do valor do serviço. Se o cliente paga um total fixo, use "Já com IBS/CBS".</small>
        </div>
      </div>

      <div className="fx-panel">
        <div className="fx-sec-title">Clientes e regime tributário deles</div>
        <p className="fx-note">Cliente no lucro presumido ou real aproveita o crédito cheio de IBS/CBS no regime híbrido. A comparação do mês usa isso.</p>
        {data.clientes.map((c) => (
          <div className="fx-cli" key={c.id}>
            <span className="fx-cli-n">{c.nome}</span>
            <select className="fx-in" value={c.regime} disabled={!canEdit} aria-label={`Regime de ${c.nome}`} onChange={(e) => f.updateCliente(c.id, { regime: e.target.value })}>
              {REGIMES_CLIENTE.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
            {canEdit && (
              <button type="button" className="fx-x" aria-label={`Remover ${c.nome}`} onClick={() => { if (window.confirm(`Remover ${c.nome}? As notas continuam, só perdem o vínculo.`)) f.removeCliente(c.id); }}>✕</button>
            )}
          </div>
        ))}
        {canEdit && (
          <form
            className="fx-cli add"
            onSubmit={async (e) => { e.preventDefault(); const r = await f.addCliente(novo.nome, novo.regime); if (r) setNovo({ nome: '', regime: 'outro' }); }}
          >
            <input className="fx-in fx-cli-n" placeholder="Novo cliente" value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} aria-label="Nome do novo cliente" />
            <select className="fx-in" value={novo.regime} onChange={(e) => setNovo({ ...novo, regime: e.target.value })} aria-label="Regime do novo cliente">
              {REGIMES_CLIENTE.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
            <button type="submit" className="btn btn-secondary" disabled={!novo.nome.trim()}>Adicionar</button>
          </form>
        )}
      </div>

      {canEdit && !isContador && (
        <div className="fx-panel">
          <div className="fx-sec-title">Trazer os dados do painel fiscal antigo</div>
          <p className="fx-note">No painel antigo (o do celular), use o botão <strong>Exportar dados</strong>. Escolha o arquivo aqui, ou cole o conteúdo na caixa. Nada é apagado no painel antigo.</p>
          <input
            type="file"
            accept=".json,application/json,text/plain"
            aria-label="Arquivo exportado do painel antigo"
            onChange={async (e) => { const file = e.target.files?.[0]; if (file) setTxt(await file.text()); e.target.value = ''; }}
          />
          <textarea className="fx-in fx-text" rows={4} placeholder="…ou cole aqui o texto exportado" value={txt} onChange={(e) => setTxt(e.target.value)} aria-label="Conteúdo exportado do painel antigo" />
          {conflict && (
            <div className="fx-pend">
              <div className="fx-pend-item">Já existem dados em {conflict.join(', ')}. Importar vai <strong>substituir</strong> as notas desse(s) ano(s).</div>
              <button type="button" className="btn btn-primary" onClick={() => importar(true)}>Substituir e importar</button>
            </div>
          )}
          <button type="button" className="btn btn-primary" disabled={!txt.trim() || f.pending > 0} onClick={() => importar(false)}>Importar</button>
          {msg && <p className={`fx-note${msg.erro ? ' err' : ''}`} role="status">{msg.texto}</p>}
        </div>
      )}

      <div className="fx-panel">
        <div className="fx-sec-title">Backup e privacidade</div>
        <button type="button" className="btn btn-secondary" onClick={baixarBackup}>Baixar backup (JSON)</button>
        <p className="fx-note">
          {isContador
            ? 'Estes dados são visíveis só para você e para a pessoa que liberou seu acesso.'
            : 'Só você e a contadora que você liberar em Administração enxergam estes dados. Outros admins, editores e visualizadores do app não veem nada daqui.'}
        </p>
      </div>
    </div>
  );
}

