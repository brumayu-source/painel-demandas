import { useState } from 'react';
import { Seg } from './ui.jsx';
import { SHARES, defRegime, fmt, getAeFaixa, notaCalc, num, tReg } from '../../lib/fiscalCalc.js';

// Calculadora rápida: quanto vai de imposto numa nota e quanto sobra, nos dois regimes.
export default function FiscalCalc({ year, cfg, yearFat, recentes }) {
  const [valor, setValor] = useState('');
  const [reg, setReg] = useState(defRegime(year));
  const val = num(valor);
  const { ae, label, idx } = getAeFaixa(yearFat > 0 ? yearFat : val * 12);
  const sh = SHARES[idx] / 100;
  const H = reg === 'hibrido';
  const darf = val > 0 ? num(cfg.darfFixo) : 0;
  const n = notaCalc(val, reg, ae, sh, cfg);
  const total = n.das + n.ibs + darf;
  const liquido = Math.max(n.cobrado - total, 0);
  const empty = val === 0;

  const nt = notaCalc(val, 'tradicional', ae, sh, cfg);
  const nh = notaCalc(val, 'hibrido', ae, sh, cfg);
  const lt = nt.cobrado - nt.das - darf;
  const lh = nh.cobrado - nh.das - nh.ibs - darf;

  return (
    <div className="fx-calc">
      <div className="fx-panel">
        <div className="fx-label">Regime para esta conta</div>
        <Seg
          value={reg}
          onChange={setReg}
          options={[{ id: 'tradicional', label: 'Tradicional' }, { id: 'hibrido', label: 'Híbrido' }]}
        />
        <div className="fx-label" style={{ marginTop: 14 }}>Valor da nota</div>
        <input
          className="fx-in fx-in-big"
          type="number"
          inputMode="decimal"
          step="0.01"
          placeholder="0,00"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          aria-label="Valor da nota"
        />
        {recentes.length > 0 && (
          <div className="fx-quick">
            {recentes.map((v) => (
              <button type="button" key={v} className="fx-quick-btn" onClick={() => setValor(String(v))}>{fmt(v)}</button>
            ))}
          </div>
        )}
      </div>

      <div className={`fx-panel fx-result${empty ? ' empty' : ''}`}>
        <div className="fx-label">Total de guias</div>
        <div className="fx-hero-val">{fmt(total)}</div>
        <div className="fx-sub">
          {empty ? 'Digite o valor de uma nota para ver o imposto e o que sobra.'
            : H ? `${fmt(n.das)} Simples + ${fmt(n.ibs)} IBS/CBS + ${fmt(darf)} DARF · alíquota ${(ae * 100).toFixed(2)}%`
              : `${fmt(n.das)} Simples + ${fmt(darf)} DARF · alíquota ${(ae * 100).toFixed(2)}%`}
        </div>
        {!empty && (
          <div className="fx-rows">
            <div className="fx-row"><span>DAS ({label})</span><span>{fmt(n.das)}</span></div>
            {H && <div className="fx-row"><span>IBS/CBS por fora ({(tReg(cfg) * 100).toFixed(2)}%)</span><span>{fmt(n.ibs)}</span></div>}
            {H && <div className="fx-row"><span>Total da nota</span><span>{fmt(n.cobrado)}</span></div>}
            <div className="fx-row"><span>DARF</span><span>{fmt(darf)}</span></div>
            <div className="fx-row strong"><span>Sobra para você</span><span>{fmt(liquido)}</span></div>
          </div>
        )}
      </div>

      {!empty && (
        <div className="fx-panel">
          <div className="fx-sec-title">Tradicional × híbrido (mesma nota, sem honorário)</div>
          <div className="fx-cmp">
            <div />
            <div className="fx-cmp-h">Tradicional</div>
            <div className="fx-cmp-h">Híbrido</div>
            <div>Sobra para você</div><div>{fmt(lt)}</div><div>{fmt(lh)}</div>
            <div>Cliente paga na nota</div><div>{fmt(nt.cobrado)}</div><div>{fmt(nh.cobrado)}</div>
            <div>Custo líquido p/ cliente no regime regular</div><div>{fmt(nt.cobrado - nt.credCli)}</div><div>{fmt(nh.cobrado - nh.credCli)}</div>
          </div>
          <p className="fx-note">No híbrido o seu DAS cai {fmt(nt.das - nh.das)} e o IBS/CBS ({fmt(nh.ibs)}) é cobrado do cliente por cima. Cliente no lucro presumido ou real recupera esse valor em crédito; pessoa física e Simples tradicional pagam a nota inteira sem crédito. O honorário maior do híbrido entra na comparação mensal, no Painel.</p>
        </div>
      )}
    </div>
  );
}
