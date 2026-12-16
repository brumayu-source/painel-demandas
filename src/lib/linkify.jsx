import { Fragment } from 'react';

// reconhece URLs soltas no meio de um texto livre (começando com http(s):// ou
// com www.) e transforma em link clicável — usado em qualquer lugar que
// mostra texto digitado pela usuária em modo leitura (notas, legenda, copy,
// comentários, propósito do pedido). Pontuação de fim de frase colada direto
// na URL (. , ; : ! ? ) ] } " ') fica de fora do link, senão "confira aqui:
// https://site.com." vira um link quebrado com o ponto final dentro.
const URL_RE = /((?:https?:\/\/|www\.)[^\s<>"')\]]+)/gi;
const IS_URL_RE = /^(?:https?:\/\/|www\.)/i;
const TRAILING_PUNCT_RE = /[.,;:!?)\]}"'`]+$/;

export function linkify(text) {
  if (!text) return text;
  const parts = String(text).split(URL_RE);
  if (parts.length === 1) return text;
  return parts.map((part, i) => {
    if (!IS_URL_RE.test(part)) return <Fragment key={i}>{part}</Fragment>;
    const trailMatch = part.match(TRAILING_PUNCT_RE);
    const trail = trailMatch ? trailMatch[0] : '';
    const core = trail ? part.slice(0, -trail.length) : part;
    if (!core) return <Fragment key={i}>{part}</Fragment>;
    const href = core.startsWith('www.') ? `https://${core}` : core;
    return (
      <Fragment key={i}>
        <a className="linkified-link" href={href} target="_blank" rel="noreferrer">{core}</a>{trail}
      </Fragment>
    );
  });
}
