import { FAIXAS, MESES, SHARES, fmt, getAeFaixa, notaCalc, num, regimeDe } from '../../lib/fiscalCalc.js';
import { mkey } from '../../lib/useFiscal.js';

export default function FiscalProjecao({ year, data, cfg }) {
  const rows = MESES.map((_, mi) => {
    const notas = data.notas.filter((n) => n.year === year && n.month === mi + 1);
    const m = data.months[mkey(year, mi + 1)] || {};
    return { mi, fat: notas.reduce((s, n) => s + num(n.valor), 0), darf: num(m.darf), cred: num(m.credito) };
  });
  const filled = rows.filter((r) => r.fat > 0);

  if (!filled.length) {
    return (
      <div className="fx-empty-big">
        Nenhum mês com notas em {year} ainda.
        <br />
        Adicione notas no Painel e a projeção aparece sozinha.
      </div>
    );
  }

  const totalReal = filled.reduce((s, r) => s + r.fat, 0);
  const media = totalReal / filled.length;
  const rest = 12 - filled.length;
  const projAnual = totalReal + media * rest;
  const { ae, label: faixa, idx: fIdx } = getAeFaixa(projAnual);

  let projDas = 0, projIbs = 0, credAno = 0, anyH = false;
  rows.forEach((r) => {
    const reg = regimeDe(year, r.mi, data.years[year]);
    const f = r.fat > 0 ? r.fat : media;
    const n = notaCalc(f, reg, ae, SHARES[fIdx] / 100, cfg);
    projDas += n.das; projIbs += n.ibs;
    if (reg === 'hibrido') anyH = true;
    credAno += r.cred;
  });
  projIbs = Math.max(projIbs - credAno, 0);
  const darfPago = rows.reduce((s, r) => s + r.darf, 0);
  const projDarf = darfPago + num(cfg.darfFixo) * rest;
  const mudaFaixa = projAnual > FAIXAS[0].max;
  const maxFat = Math.max(...rows.map((r) => (r.fat > 0 ? r.fat : media)), 1);

  return (
    <div className="fx-proj">
      <div className="fx-hero">
        <div className="fx-hero-label">Faturamento projetado {year}</div>
        <div className="fx-hero-val">{fmt(projAnual)}</div>
        <div className="fx-hero-sub">{fmt(media)}/mês · {filled.length} {filled.length === 1 ? 'mês real' : 'meses reais'} · {faixa}</div>
      </div>
      <div className="fx-grid2">
        <div className="fx-card">
          <div className="fx-label">Simples projetado</div>
          <div className="fx-val neg">{fmt(projDas)}</div>
          <div className="fx-sub">alíquota {(ae * 100).toFixed(2)}%{anyH ? ' · DAS sem IBS/CBS nos meses híbridos' : ''}</div>
        </div>
        <div className="fx-card">
          <div className="fx-label">DARF projetado</div>
          <div className="fx-val warn">{fmt(projDarf)}</div>
          <div className="fx-sub">{rest} {rest === 1 ? 'mês restante' : 'meses restantes'}</div>
        </div>
        {projIbs > 0 && (
          <div className="fx-card wide">
            <div className="fx-label">IBS/CBS por fora projetado</div>
            <div className="fx-val acc">{fmt(projIbs)}</div>
            <div className="fx-sub">cobrado do cliente na nota e repassado{credAno > 0 ? ` · já abatido o crédito de compras de ${fmt(credAno)}` : ''}</div>
          </div>
        )}
        <div className="fx-card wide">
          <div className="fx-label">Total de guias no ano</div>
          <div className="fx-val">{fmt(projDas + projDarf + projIbs)}</div>
          <div className="fx-sub">Simples + DARF{projIbs > 0 ? ' + IBS/CBS' : ''} estimados</div>
        </div>
      </div>
      {mudaFaixa && (
        <div className="fx-alert yellow">
          <div className="fx-alert-body">Nesse ritmo você vai ultrapassar R$ 180 mil e subir para a 2ª faixa (~9–11%). Sem retroatividade: a alíquota maior vale a partir do mês em que ultrapassar.</div>
        </div>
      )}
      <div className="fx-panel">
        <div className="fx-sec-title">Faturamento mês a mês</div>
        {rows.map((r) => {
          const real = r.fat > 0;
          const v = real ? r.fat : media;
          return (
            <div className="fx-tl" key={r.mi}>
              <span className={`fx-tl-m${real ? '' : ' proj'}`}>{MESES[r.mi].slice(0, 3)}</span>
              <div className="fx-bar"><div className={`fx-bar-fill${real ? '' : ' proj'}`} style={{ width: `${Math.round((v / maxFat) * 100)}%` }} /></div>
              <span className={`fx-tl-v${real ? '' : ' proj'}`}>{fmt(v)}</span>
            </div>
          );
        })}
        <p className="fx-note">Projeção pela média dos meses já preenchidos. Não considera sazonalidade. Confirme com a contabilidade.{anyH ? ' No híbrido, o IBS/CBS que você recolhe é somado ao valor da nota, então passa pela sua guia mas não é custo seu.' : ''}</p>
      </div>
    </div>
  );
}
