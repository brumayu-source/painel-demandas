export const STAGES = [
  { id: 'todo', label: 'A Fazer' },
  { id: 'doing', label: 'Em Andamento' },
  { id: 'review', label: 'Em Revisão' },
  { id: 'aprovacao', label: 'Em Aprovação' },
  { id: 'done', label: 'Concluído' },
];

export function stageLabel(id) {
  return STAGES.find((s) => s.id === id)?.label || id;
}

export function stageColorVar(id) {
  if (id === 'todo') return 'var(--border-strong)';
  if (id === 'doing') return 'var(--accent)';
  if (id === 'review') return 'var(--warning)';
  if (id === 'aprovacao') return 'var(--serious)';
  return 'var(--good)';
}

export function teamColorVar(team) {
  if (!team) return 'var(--border-strong)';
  return `var(--team-${(team.slot % 8) + 1})`;
}

export function categoryColorVar(category) {
  if (!category) return 'var(--border-strong)';
  return `var(--category-${(category.slot % 8) + 1})`;
}

export const PERSON_COLOR_COUNT = 9;

// nome de cada cor da paleta --person-N, na ordem — usado nos botõezinhos de
// escolha de cor lá na Administração
export const PERSON_COLOR_NAMES = ['Roxo', 'Verde-água', 'Laranja', 'Azul', 'Rosa', 'Âmbar', 'Ciano', 'Verde', 'Marrom'];

// cor do avatar de cada pessoa: se ela tiver uma cor escolhida à mão em
// Administração > Usuários (profile.color_slot), usa essa sempre. Sem
// escolha manual, cai num hash estável do id (sempre a mesma cor pro mesmo
// UUID) — assim ninguém fica sem cor até alguém escolher uma pra ela.
export function personColorVar(person) {
  const id = typeof person === 'string' ? person : person?.id;
  if (!id) return 'var(--text-muted)';
  const slot = typeof person === 'object' ? person.color_slot : null;
  if (slot !== null && slot !== undefined && slot !== '') {
    return `var(--person-${(Number(slot) % PERSON_COLOR_COUNT) + 1})`;
  }
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return `var(--person-${(hash % PERSON_COLOR_COUNT) + 1})`;
}

export function todayStr() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

export function daysDiff(a, b) {
  const da = new Date(a + 'T00:00:00');
  const db = new Date(b + 'T00:00:00');
  return Math.round((da - db) / 86400000);
}

export function fmtDateShort(dstr) {
  if (!dstr) return '';
  const [, m, d] = dstr.split('-');
  return `${d}/${m}`;
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export function fmtDateLong(dOrStr) {
  if (!dOrStr) return '';
  const d = typeof dOrStr === 'string' ? new Date(dOrStr) : dOrStr;
  return `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}`;
}

export function relDays(dstr) {
  const n = daysDiff(dstr, todayStr());
  if (n === 0) return 'hoje';
  if (n === 1) return 'amanhã';
  if (n === -1) return 'ontem';
  if (n > 1) return `em ${n}d`;
  return `há ${-n}d`;
}

export function monthYearLabel(dOrStr) {
  if (!dOrStr) return '';
  const d = typeof dOrStr === 'string' ? new Date(dOrStr) : dOrStr;
  const label = `${MESES[d.getMonth()]} de ${d.getFullYear()}`;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024; // 15MB por arquivo

export function fmtBytes(n) {
  if (!n && n !== 0) return '';
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
  return (n / (1024 * 1024)).toFixed(1) + ' MB';
}

export const MONTHS_LONG = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

export const WEEKDAYS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function pad2(n) { return String(n).padStart(2, '0'); }
function ymd(y, m, d) { return `${y}-${pad2(m + 1)}-${pad2(d)}`; } // m: 0-indexado

// monta as semanas (dom→sáb) de um mês pra visão de calendário — inclui os
// dias de encaixe do mês anterior/seguinte pra fechar a primeira e a última
// semana, do mesmo jeito que um calendário de verdade mostra
export function buildCalendarWeeks(year, month) {
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = firstWeekday; i > 0; i--) {
    const d = new Date(year, month, 1 - i);
    cells.push({ date: ymd(d.getFullYear(), d.getMonth(), d.getDate()), day: d.getDate(), inMonth: false });
  }
  const todayKey = todayStr();
  for (let d = 1; d <= daysInMonth; d++) {
    const date = ymd(year, month, d);
    cells.push({ date, day: d, inMonth: true, isToday: date === todayKey });
  }
  while (cells.length % 7 !== 0) {
    const last = cells[cells.length - 1];
    const [y, m, d] = last.date.split('-').map(Number);
    const nd = new Date(y, m - 1, d + 1);
    cells.push({ date: ymd(nd.getFullYear(), nd.getMonth(), nd.getDate()), day: nd.getDate(), inMonth: false });
  }
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

// tipos de conteúdo da área "Conteúdo" (Social Media)
export const CONTENT_FORMATS = [
  { id: 'post', label: 'Post' },
  { id: 'carrossel', label: 'Carrossel' },
  { id: 'story', label: 'Story' },
  { id: 'video', label: 'Vídeo' },
];

export function contentFormatLabel(id) {
  return CONTENT_FORMATS.find((f) => f.id === id)?.label || id;
}

// fluxo granular de Conteúdo, dividido nas 3 fases (Plano/Mídia/Publicação)
// que a Giulia descreveu: copy > aprovação > design > aprovação > programação.
// Cada conteúdo passa por esses estágios em vez do fluxo genérico de Demanda
// (STAGES, acima) — Demandas continuam usando o de sempre, sem relação com
// este aqui.
export const CONTENT_STAGES = [
  { id: 'planejamento', label: 'Planejamento', phase: 'midia', colorVar: 'var(--border-strong)' },
  { id: 'copy', label: 'Escrevendo copy', phase: 'midia', colorVar: 'var(--accent)' },
  { id: 'aprovacao_copy', label: 'Aguardando aprovação (copy)', phase: 'midia', colorVar: 'var(--warning)' },
  // pedido de ajuste na aprovação volta pra uma etapa própria (em vez de
  // simplesmente "Escrevendo copy"/"Em design" de novo) — assim dá pra
  // diferenciar, de relance, o que é retrabalho do que é trabalho novo
  { id: 'ajuste_copy', label: 'Ajuste de copy', phase: 'midia', colorVar: 'var(--critical)' },
  { id: 'design', label: 'Em design', phase: 'midia', colorVar: 'var(--accent)' },
  { id: 'aprovacao_design', label: 'Aguardando aprovação (design)', phase: 'midia', colorVar: 'var(--warning)' },
  { id: 'ajuste_design', label: 'Ajuste de design', phase: 'midia', colorVar: 'var(--critical)' },
  { id: 'agendado', label: 'Agendado', phase: 'publicacao', colorVar: 'var(--serious)' },
  { id: 'publicado', label: 'Publicado', phase: 'publicacao', colorVar: 'var(--good)' },
];

export const CONTENT_PHASES = [
  { id: 'midia', label: 'Design' },
  { id: 'publicacao', label: 'Publicação' },
];

// a qual fase (Plano/Mídia/Publicação) um estágio de conteúdo pertence — usada
// pra abrir a aba certa do ContentModal conforme o estágio atual
export function contentPhaseOf(stage) {
  return CONTENT_STAGES.find((s) => s.id === stage)?.phase || 'midia';
}

// status de aprovação de um conteúdo — cor e rótulo específicos pro
// ambiente de Conteúdo (diferente do status genérico de demanda). Mantém os
// rótulos antigos (aprovacao/review/done) como fallback pra qualquer registro
// que por acaso não tenha passado pela migração dos estágios granulares.
export function contentStatusLabel(stage) {
  const found = CONTENT_STAGES.find((s) => s.id === stage);
  if (found) return found.label;
  if (stage === 'aprovacao') return 'Aguardando aprovação';
  if (stage === 'review') return 'Ajuste solicitado';
  if (stage === 'done') return 'Aprovado';
  return stageLabel(stage);
}

export function contentStatusColorVar(stage) {
  const found = CONTENT_STAGES.find((s) => s.id === stage);
  if (found) return found.colorVar;
  if (stage === 'aprovacao') return 'var(--warning)';
  if (stage === 'review') return 'var(--critical)';
  if (stage === 'done') return 'var(--good)';
  return 'var(--border-strong)';
}

export function initials(name) {
  if (!name) return '?';
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// ordena os cards do quadro conforme o critério escolhido no botão "Ordenar":
// 'created' mantém a ordem original (por criação), 'alpha' ordena pelo
// título (A→Z, acentos tratados via localeCompare pt-BR), 'date-asc'/
// 'date-desc' ordenam pelo prazo de entrega — sem prazo sempre vai pro
// final da lista, nas duas direções.
export function sortTasks(items, sortBy) {
  if (sortBy === 'alpha') {
    return [...items].sort((a, b) => a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base' }));
  }
  if (sortBy === 'date-asc' || sortBy === 'date-desc') {
    const dir = sortBy === 'date-asc' ? 1 : -1;
    return [...items].sort((a, b) => {
      if (!a.due_date && !b.due_date) return 0;
      if (!a.due_date) return 1;
      if (!b.due_date) return -1;
      if (a.due_date < b.due_date) return -1 * dir;
      if (a.due_date > b.due_date) return 1 * dir;
      return 0;
    });
  }
  return items;
}
