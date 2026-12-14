// Cálculos do módulo Fiscal (Simples Nacional, Anexo III) — portado do "Painel Fiscal"
// de arquivo único. Funções puras: não falam com o banco nem com o React.

export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

export const FAIXAS = [
  { max: 180000, aliq: 0.06, ded: 0, label: '6% · 1ª faixa' },
  { max: 360000, aliq: 0.112, ded: 9360, label: '~9–11% · 2ª faixa' },
  { max: 720000, aliq: 0.135, ded: 17640, label: '~11–13% · 3ª faixa' },
  { max: 1800000, aliq: 0.16, ded: 35640, label: '~13–15% · 4ª faixa' },
  { max: 3600000, aliq: 0.21, ded: 125640, label: '~15–19% · 5ª faixa' },
];

// Anexo III, parcela de CBS+IBS dentro do DAS em 2027–2028 (LC 227/2026), por faixa
export const SHARES = [15.6, 17.1, 16.6, 16.6, 15.6];

// CBS 2027: alíquota de referência 10,5% (Res. Senado 61/2026) menos 0,1 p.p. que vão para o IBS; IBS 0,1% em 2027–2028
export const CFG_DEF = { aliqDas: 6, shareDas: 15.6, cbs: 10.4, ibs: 0.1, modo: 'servico', darfFixo: 178.31 };
export const HON_DEF = { tradicional: 350, hibrido: 550 };

export const REGIMES_CLIENTE = [
  { id: 'presumido', label: 'Lucro presumido' },
  { id: 'real', label: 'Lucro real' },
  { id: 'simples', label: 'Simples Nacional' },
  { id: 'mei', label: 'MEI' },
  { id: 'pf', label: 'Pessoa física' },
  { id: 'outro', label: 'Não informado' },
];
export const regimeClienteLabel = (id) => REGIMES_CLIENTE.find((r) => r.id === id)?.label || 'Não informado';
// quem apura IBS/CBS pelo regime regular toma o crédito cheio da nota
export const aproveitaCredito = (id) => id === 'presumido' || id === 'real';

export function num(v) {
  const n = typeof v === 'number' ? v : parseFloat(v);
  return Number.isFinite(n) ? n : 0;
}

export function fmt(v) {
  if (v === null || v === undefined || v === '' || Number.isNaN(Number(v))) return '—';
  return 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export const round2 = (v) => Math.round((num(v) + Number.EPSILON) * 100) / 100;

// normaliza nome de cliente para comparar ("B-Pet" == "b pet" == "BPET")
export const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');

export const defRegime = (y) => (y >= 2027 ? 'hibrido' : 'tradicional');

export const cfgOf = (settings) => ({ ...CFG_DEF, ...settings?.cfg });
export const honOf = (settings) => ({
  tradicional: settings ? num(settings.honorario_tradicional) : HON_DEF.tradicional,
  hibrido: settings ? num(settings.honorario_hibrido) : HON_DEF.hibrido,
});

/* REGIME: tradicional (IBS/CBS dentro do DAS) ou híbrido (IBS/CBS por fora, regime regular).
   A opção é por semestre e só vale a partir de 2027. mi = 0..11 */
export function regimeDe(year, mi, yearRow) {
  if (year < 2027) return 'tradicional';
  const r = mi < 6 ? yearRow?.regime_s1 : yearRow?.regime_s2;
  return r === 'tradicional' ? 'tradicional' : 'hibrido';
}

export const tReg = (cfg) => (num(cfg.cbs) + num(cfg.ibs)) / 100;

/* ae e share em fração (0.06 / 0.156). val = valor digitado da nota. */
export function notaCalc(val, reg, ae, share, cfg) {
  if (reg !== 'hibrido') return { base: val, das: val * ae, ibs: 0, cobrado: val, credCli: val * ae * share };
  const t = tReg(cfg);
  const base = cfg.modo === 'total' ? val / (1 + t) : val;
  const ibs = base * t;
  return { base, das: base * ae * (1 - share), ibs, cobrado: base + ibs, credCli: ibs };
}

// notas: [{ valor }]
export function calcMes(notas, reg, credito, cfg) {
  const ae = num(cfg.aliqDas) / 100;
  const sh = num(cfg.shareDas) / 100;
  let base = 0, das = 0, deb = 0;
  for (const x of notas) {
    const v = num(x.valor);
    if (v > 0) {
      const n = notaCalc(v, reg, ae, sh, cfg);
      base += n.base; das += n.das; deb += n.ibs;
    }
  }
  const cred = reg === 'hibrido' ? num(credito) : 0;
  return { reg, base, das, deb, cred, ibscbs: Math.max(deb - cred, 0) };
}

export function getAeFaixa(rbt12) {
  let idx = FAIXAS.findIndex((x) => rbt12 <= x.max);
  if (idx < 0) idx = FAIXAS.length - 1;
  const f = FAIXAS[idx];
  if (!rbt12) return { ae: 0.06, label: FAIXAS[0].label, idx: 0 };
  return { ae: Math.max((rbt12 * f.aliq - f.ded) / rbt12, 0), label: f.label, idx };
}

export function honorarioDoMes(monthRow, reg, settings) {
  if (monthRow && monthRow.honorario !== null && monthRow.honorario !== undefined) return num(monthRow.honorario);
  return honOf(settings)[reg];
}

export function mesAtivo(notas, monthRow) {
  if (notas.length > 0) return true;
  return !!monthRow && (num(monthRow.simples) > 0 || num(monthRow.darf) > 0 || num(monthRow.ibscbs) > 0);
}

/* Compara tradicional x híbrido para as notas do mês, com os dados reais de cada cliente. */
export function comparar({ notas, clientesById, credito, cfg, hon }) {
  const ae = num(cfg.aliqDas) / 100;
  const sh = num(cfg.shareDas) / 100;
  let liqT = 0, liqH = 0, dasT = 0, dasH = 0;
  let cliLiqT = 0, cliLiqH = 0, cliCredT = 0, cliCredH = 0, valorRegular = 0, valorTotal = 0;
  for (const x of notas) {
    const v = num(x.valor);
    if (v <= 0) continue;
    const nt = notaCalc(v, 'tradicional', ae, sh, cfg);
    const nh = notaCalc(v, 'hibrido', ae, sh, cfg);
    dasT += nt.das; dasH += nh.das;
    liqT += nt.cobrado - nt.das;
    liqH += nh.cobrado - nh.das - nh.ibs;
    valorTotal += v;
    const cli = x.cliente_id ? clientesById[x.cliente_id] : null;
    if (cli && aproveitaCredito(cli.regime)) {
      valorRegular += v;
      cliCredT += nt.credCli; cliCredH += nh.credCli;
      cliLiqT += nt.cobrado - nt.credCli;
      cliLiqH += nh.cobrado - nh.credCli;
    }
  }
  const cred = num(credito);
  const difHon = hon.hibrido - hon.tradicional;
  const economiaDas = dasT - dasH;
  const saldo = liqH + cred - liqT - difHon;
  const t = tReg(cfg);
  const empateCompras = saldo < 0 && t > 0 ? -saldo / t : 0;
  return { dasT, dasH, economiaDas, difHon, cred, saldo, empateCompras, valorTotal, valorRegular, cliCredT, cliCredH, cliLiqT, cliLiqH };
}

/* Pendências de um mês. visão 'dona' = o que falta ela fazer; visão 'contadora' = o que falta conferir. */
export function pendenciasMes({ notas, monthRow, reg, settings, visao }) {
  const m = monthRow || {};
  const out = { semEmissao: 0, semEnvio: 0, guias: 0, receber: 0, conferir: 0 };
  if (!mesAtivo(notas, monthRow)) return { ...out, total: 0 };
  for (const n of notas) {
    if (num(n.valor) <= 0) continue;
    if (!n.emitida_em) out.semEmissao += 1;
    else if (!n.enviada_em) out.semEnvio += 1;
    if (n.enviada_em && !n.recebida_em) out.receber += 1;
    if (n.recebida_em && !n.conferida_em) out.conferir += 1;
  }
  if (num(m.simples) > 0 && !m.das_pago_em) out.guias += 1;
  if (reg === 'hibrido' && num(m.ibscbs) > 0 && !m.ibscbs_pago_em) out.guias += 1;
  if (num(m.darf) > 0 && !m.darf_pago_em) out.guias += 1;
  if (honorarioDoMes(m, reg, settings) > 0 && !m.honorario_pago_em) out.guias += 1;
  const total = visao === 'contadora' ? out.receber + out.conferir : out.semEmissao + out.semEnvio + out.guias;
  return { ...out, total };
}

/* ---------- datas ---------- */
export const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
// aceita 'YYYY-MM-DD' (coluna date) ou ISO completo (coluna timestamptz); devolve 'YYYY-MM-DD' no fuso local
export function dateOf(v) {
  if (!v) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const tsOf = (dateStr) => new Date(`${dateStr}T12:00:00`).toISOString();
export function brDate(dateStr) {
  const [y, m, d] = String(dateStr).split('-');
  return y && m && d ? `${d}/${m}` : '';
}
