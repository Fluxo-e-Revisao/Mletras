import {
  BLUEPRINT_LIMITS,
  EditorialRecord,
  EditorialRecordInput,
  Etapa,
  ETAPAS,
  StatusMaterial,
  STATUS_MATERIAIS,
  StatusPagamento,
  STATUS_PAGAMENTOS,
  TipoPrestador,
} from '../types/editorial';

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(isoDate: string, days: number): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return todayISO();
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function parseISODateUTC(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function diffCalendarDays(startISO: string, endISO: string): number | null {
  const start = parseISODateUTC(startISO);
  const end = parseISODateUTC(endISO);
  if (!start || !end) return null;
  const ms = end.getTime() - start.getTime();
  return Math.max(0, Math.round(ms / (1000 * 60 * 60 * 24)));
}

export function diffBusinessDays(startISO: string, endISO: string): number | null {
  const start = parseISODateUTC(startISO);
  const end = parseISODateUTC(endISO);
  if (!start || !end) return null;
  if (end.getTime() <= start.getTime()) return 0;

  let count = 0;
  const cur = new Date(start.getTime());
  while (cur.getTime() < end.getTime()) {
    cur.setUTCDate(cur.getUTCDate() + 1);
    const day = cur.getUTCDay();
    if (day !== 0 && day !== 6) {
      count += 1;
    }
  }
  return count;
}

export function computeLeadTime(record: Pick<EditorialRecordInput, 'dataEnvio' | 'dataRecebimento'>): {
  diasCorridos: number | null;
  diasUteis: number | null;
} {
  if (!record.dataRecebimento) {
    return { diasCorridos: null, diasUteis: null };
  }
  return {
    diasCorridos: diffCalendarDays(record.dataEnvio, record.dataRecebimento),
    diasUteis: diffBusinessDays(record.dataEnvio, record.dataRecebimento),
  };
}

export function isDeliveredOnTime(
  record: Pick<EditorialRecordInput, 'dataEntregaEstipulada' | 'dataRecebimento'>,
): boolean | null {
  if (!record.dataRecebimento || !record.dataEntregaEstipulada) return null;
  return record.dataRecebimento <= record.dataEntregaEstipulada;
}

export function isRecordOverdue(
  record: Pick<EditorialRecordInput, 'statusMaterial' | 'dataEntregaEstipulada' | 'dataRecebimento'>,
  referenceDateISO: string = todayISO(),
): boolean {
  if (record.statusMaterial === 'Cancelado') return false;
  if (record.dataRecebimento) {
    return record.dataRecebimento > record.dataEntregaEstipulada;
  }
  if (record.statusMaterial === 'Validado' || record.statusMaterial === 'Recebido') {
    return false;
  }
  return record.statusMaterial === 'Atrasado' || referenceDateISO > record.dataEntregaEstipulada;
}

export function buildRetranca(parts: {
  materia: string;
  livro: string;
  anoSerie: string;
  unidade: string;
  capitulo: string;
}): string {
  const normalize = (s: string) =>
    s
      .trim()
      .toUpperCase()
      .replace(/\s+/g, ' ');
  const mat = normalize(parts.materia || 'MATERIA');
  const liv = normalize(parts.livro || 'LE');
  const ano = normalize(parts.anoSerie || '6º ANO');
  const un = normalize(parts.unidade || 'U1').replace(/^U(\d)/, 'UN$1');
  const cap = normalize(parts.capitulo || 'C1').replace(/^C(\d)/, 'CAP$1');
  return `${mat}_${liv}_${ano}_${un}_${cap}`.slice(0, BLUEPRINT_LIMITS.retrancaMax);
}

export function formatDateBR(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function formatMonthBR(yyyyMm: string): string {
  if (!/^\d{4}-\d{2}$/.test(yyyyMm)) return yyyyMm;
  const [year, month] = yyyyMm.split('-');
  const names = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const idx = Number(month) - 1;
  return `${names[idx] ?? month}/${year.slice(2)}`;
}

export function formatBRL(value: number, decimals: 0 | 2 = 2): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatNumberBR(value: number, maxDecimals = 0): string {
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  }).format(Number.isFinite(value) ? value : 0);
}

export function sanitizeRecordInput(input: EditorialRecordInput): EditorialRecordInput {
  const paginas = Math.max(1, Math.min(BLUEPRINT_LIMITS.maxPaginas, Math.round(Number(input.quantidadePaginas) || 1)));
  const valorPag = Math.max(0, Math.min(BLUEPRINT_LIMITS.maxValorPorPagina, Number(input.valorPorPagina) || 0));
  const valorTotal = Math.round(paginas * valorPag * 100) / 100;

  return {
    materia: (input.materia || 'Geral').trim().slice(0, BLUEPRINT_LIMITS.materiaMax),
    retranca: (input.retranca || 'MATERIAL').trim().slice(0, BLUEPRINT_LIMITS.retrancaMax),
    projeto: (input.projeto || 'PNLD').trim().slice(0, BLUEPRINT_LIMITS.projetoMax),
    anoSerie: (input.anoSerie || '6º Ano').trim().slice(0, BLUEPRINT_LIMITS.anoSerieMax),
    unidade: (input.unidade || 'U1').trim().slice(0, BLUEPRINT_LIMITS.unidadeMax),
    capitulo: (input.capitulo || 'C1').trim().slice(0, BLUEPRINT_LIMITS.capituloMax),
    livro: (input.livro || 'LE').trim().slice(0, BLUEPRINT_LIMITS.livroMax),
    etapa: ETAPAS.includes(input.etapa) ? input.etapa : 'P0',
    revisor: (input.revisor || 'A definir').trim().slice(0, BLUEPRINT_LIMITS.revisorMax),
    tipoPrestador: input.tipoPrestador === 'BUREAU' ? 'BUREAU' : 'REVISOR',
    statusMaterial: STATUS_MATERIAIS.includes(input.statusMaterial) ? input.statusMaterial : 'Enviado',
    quantidadePaginas: paginas,
    valorPorPagina: Math.round(valorPag * 100) / 100,
    valorTotal,
    dataEnvio: /^\d{4}-\d{2}-\d{2}$/.test(input.dataEnvio) ? input.dataEnvio : todayISO(),
    dataEntregaEstipulada: /^\d{4}-\d{2}-\d{2}$/.test(input.dataEntregaEstipulada)
      ? input.dataEntregaEstipulada
      : addDaysISO(todayISO(), 6),
    dataRecebimento: /^\d{4}-\d{2}-\d{2}$/.test(input.dataRecebimento) ? input.dataRecebimento : '',
    statusPagamento: STATUS_PAGAMENTOS.includes(input.statusPagamento) ? input.statusPagamento : 'Pendente',
    dataPagamento: /^\d{4}-\d{2}-\d{2}$/.test(input.dataPagamento) ? input.dataPagamento : '',
    observacoes: (input.observacoes || '').trim().slice(0, BLUEPRINT_LIMITS.observacoesMax),
  };
}

function normalizeHeader(h: string): string {
  return h
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parseDateFlexible(raw: string): string {
  const s = (raw || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const br = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (br) {
    const day = br[1].padStart(2, '0');
    const month = br[2].padStart(2, '0');
    const year = br[3].length === 2 ? `20${br[3]}` : br[3];
    return `${year}-${month}-${day}`;
  }
  return '';
}

function parseNumberFlexible(raw: string): number {
  const clean = (raw || '')
    .replace(/R\$/gi, '')
    .replace(/\s+/g, '')
    .trim();
  if (!clean) return 0;
  // Handle pt-BR format: 1.234,56 -> 1234.56
  if (clean.includes(',')) {
    const normalized = clean.replace(/\./g, '').replace(',', '.');
    const num = Number(normalized);
    return Number.isFinite(num) ? num : 0;
  }
  const num = Number(clean);
  return Number.isFinite(num) ? num : 0;
}

function splitCSVRow(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function mapEtapa(raw: string): Etapa {
  const up = (raw || '').trim().toUpperCase().replace(/\s+/g, ' ');
  if (up === 'P 0' || up === 'P0') return 'P0';
  if (up === 'P 1' || up === 'P1') return 'P1';
  if (up === 'P 2' || up === 'P2') return 'P2';
  if (up === 'P 3' || up === 'P3') return 'P3';
  if (up === 'P 4' || up === 'P4') return 'P4';
  if (up.includes('PDF')) return 'BATIDA PDF';
  if (up.includes('AVULSA')) return 'BATIDAS AVULSAS';
  if (up.includes('SUMARIO') || up.includes('SUMÁRIO')) return 'BATIDA SUMÁRIO';
  return 'P0';
}

function mapStatusMaterial(raw: string): StatusMaterial {
  const norm = normalizeHeader(raw);
  if (norm.includes('valid')) return 'Validado';
  if (norm.includes('receb')) return 'Recebido';
  if (norm.includes('revis') || norm.includes('andamento')) return 'Em Revisão';
  if (norm.includes('atras')) return 'Atrasado';
  if (norm.includes('cancel')) return 'Cancelado';
  return 'Enviado';
}

function mapStatusPagamento(raw: string): StatusPagamento {
  const norm = normalizeHeader(raw);
  if (norm.includes('efetu') || norm.includes('pago')) return 'Efetuado';
  if (norm.includes('agend')) return 'Agendado';
  return 'Pendente';
}

function mapTipoPrestador(raw: string, revisorName: string): TipoPrestador {
  const norm = normalizeHeader(raw);
  if (norm.includes('bureau')) return 'BUREAU';
  if (norm.includes('revis')) return 'REVISOR';
  return normalizeHeader(revisorName).includes('bureau') ? 'BUREAU' : 'REVISOR';
}

export function parseEditorialCSV(csvText: string): EditorialRecordInput[] {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headerLine = lines[0];
  const semicolonCount = (headerLine.match(/;/g) || []).length;
  const commaCount = (headerLine.match(/,/g) || []).length;
  const delimiter = semicolonCount >= commaCount ? ';' : ',';

  const headers = splitCSVRow(headerLine, delimiter).map(normalizeHeader);

  const findCol = (candidates: string[]): number =>
    headers.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

  const idx = {
    materia: findCol(['materia']),
    retranca: findCol(['retranca']),
    projeto: findCol(['projeto']),
    anoSerie: findCol(['ano serie', 'ano']),
    unidade: findCol(['unidade']),
    capitulo: findCol(['capitulo']),
    livro: findCol(['livro']),
    etapa: findCol(['etapa']),
    revisor: findCol(['revisor']),
    statusMaterial: findCol(['status material', 'status do material']),
    paginas: findCol(['quantidade de pgs', 'paginas', 'qtd pgs', 'pgs']),
    valorPag: findCol(['valor por p', 'valor pagina', 'valor unitario']),
    dataEnvio: findCol(['data de envio', 'envio']),
    dataEstipulada: findCol(['data de entrega estipulada', 'entrega estipulada', 'estipulada']),
    dataRecebimento: findCol(['data de recebimento', 'recebimento']),
    statusPagamento: findCol(['status pagamento', 'pagamento status']),
    dataPagamento: findCol(['data do pagamento', 'data pagamento']),
    observacoes: findCol(['observacoes', 'obs']),
    tipoPrestador: findCol(['tipo de prestador', 'prestador', 'grupo']),
  };

  const parsed: EditorialRecordInput[] = [];
  for (let r = 1; r < lines.length; r += 1) {
    const cols = splitCSVRow(lines[r], delimiter);
    const get = (i: number) => (i >= 0 && i < cols.length ? cols[i] : '');

    const materia = get(idx.materia);
    const retranca = get(idx.retranca);
    const revisor = get(idx.revisor);
    if (!materia && !retranca && !revisor) continue;

    const anoSerie = get(idx.anoSerie) || '6º Ano';
    const unidade = get(idx.unidade) || 'U1';
    const capitulo = get(idx.capitulo) || 'C1';
    const livro = get(idx.livro) || 'LE';
    const paginas = Math.max(1, Math.round(parseNumberFlexible(get(idx.paginas)) || 1));
    const valorPag = parseNumberFlexible(get(idx.valorPag));
    const dataEnvio = parseDateFlexible(get(idx.dataEnvio)) || todayISO();
    const dataEstipulada = parseDateFlexible(get(idx.dataEstipulada)) || addDaysISO(dataEnvio, 6);
    const dataRecebimento = parseDateFlexible(get(idx.dataRecebimento));

    parsed.push(
      sanitizeRecordInput({
        materia: materia || 'Geral',
        retranca:
          retranca ||
          buildRetranca({
            materia: materia || 'Geral',
            livro,
            anoSerie,
            unidade,
            capitulo,
          }),
        projeto: get(idx.projeto) || 'PNLD',
        anoSerie,
        unidade,
        capitulo,
        livro,
        etapa: mapEtapa(get(idx.etapa)),
        revisor: revisor || 'A definir',
        tipoPrestador: mapTipoPrestador(get(idx.tipoPrestador), revisor),
        statusMaterial: mapStatusMaterial(get(idx.statusMaterial)),
        quantidadePaginas: paginas,
        valorPorPagina: valorPag,
        valorTotal: Math.round(paginas * valorPag * 100) / 100,
        dataEnvio,
        dataEntregaEstipulada: dataEstipulada,
        dataRecebimento,
        statusPagamento: mapStatusPagamento(get(idx.statusPagamento)),
        dataPagamento: parseDateFlexible(get(idx.dataPagamento)),
        observacoes: get(idx.observacoes),
      }),
    );
  }

  return parsed;
}

export function exportRecordsToCSV(records: EditorialRecord[]): void {
  const headers = [
    'MATÉRIA',
    'RETRANCA',
    'PROJETO',
    'ANO/SÉRIE',
    'UNIDADE',
    'CAPÍTULO',
    'LIVRO',
    'ETAPA',
    'REVISOR(A)',
    'STATUS MATERIAL',
    'QUANTIDADE DE PGS',
    'VALOR POR PÁG.',
    'TOTAL',
    'DATA DE ENVIO DO MATERIAL',
    'DATA DE ENTREGA ESTIPULADA',
    'DATA DE RECEBIMENTO DO MATERIAL',
    'STATUS PAGAMENTO',
    'DATA DO PAGAMENTO',
    'OBSERVAÇÕES',
    'LEAD TIME DE REVISÃO',
    'TIPO DE PRESTADOR',
  ];

  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(';') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = records.map((rec) => {
    const lead = computeLeadTime(rec).diasCorridos;
    return [
      rec.materia,
      rec.retranca,
      rec.projeto,
      rec.anoSerie,
      rec.unidade,
      rec.capitulo,
      rec.livro,
      rec.etapa,
      rec.revisor,
      rec.statusMaterial,
      rec.quantidadePaginas,
      rec.valorPorPagina.toFixed(2).replace('.', ','),
      rec.valorTotal.toFixed(2).replace('.', ','),
      formatDateBR(rec.dataEnvio),
      formatDateBR(rec.dataEntregaEstipulada),
      rec.dataRecebimento ? formatDateBR(rec.dataRecebimento) : '',
      rec.statusPagamento,
      rec.dataPagamento ? formatDateBR(rec.dataPagamento) : '',
      rec.observacoes,
      lead === null ? '' : lead,
      rec.tipoPrestador,
    ]
      .map(escape)
      .join(';');
  });

  const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `gestao-revisao-${todayISO()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * 10 representative PNLD records (compliant with <= 10 docs explicit seed limit)
 * spanning Apr–Sep/2026, P0–Batida Sumário, Bureau & Revisores.
 */
export const SAMPLE_PNLD_RECORDS: EditorialRecordInput[] = [
  {
    materia: 'Geografia',
    retranca: 'GEOGRAFIA_LE_6º ANO_UN1_CAP1',
    projeto: 'PNLD EFAF',
    anoSerie: '6º Ano',
    unidade: 'U1',
    capitulo: 'C1',
    livro: 'LE',
    etapa: 'P0',
    revisor: 'GERCYANE',
    tipoPrestador: 'REVISOR',
    statusMaterial: 'Validado',
    quantidadePaginas: 22,
    valorPorPagina: 8.0,
    valorTotal: 176.0,
    dataEnvio: '2026-03-31',
    dataEntregaEstipulada: '2026-04-06',
    dataRecebimento: '2026-04-05',
    statusPagamento: 'Efetuado',
    dataPagamento: '2026-05-12',
    observacoes: 'Entrega dentro do prazo previsto.',
  },
  {
    materia: 'História',
    retranca: 'HISTÓRIA_LE_6º ANO_UN1_CAP2',
    projeto: 'PNLD EFAF',
    anoSerie: '6º Ano',
    unidade: 'U1',
    capitulo: 'C2',
    livro: 'LE',
    etapa: 'P0',
    revisor: 'DANIELLE',
    tipoPrestador: 'REVISOR',
    statusMaterial: 'Validado',
    quantidadePaginas: 16,
    valorPorPagina: 8.0,
    valorTotal: 128.0,
    dataEnvio: '2026-04-06',
    dataEntregaEstipulada: '2026-04-12',
    dataRecebimento: '2026-04-17',
    statusPagamento: 'Efetuado',
    dataPagamento: '2026-05-12',
    observacoes: 'Pequeno ajuste na iconografia solicitada.',
  },
  {
    materia: 'História',
    retranca: 'HISTÓRIA_LE_6º ANO_UN2_CAP4',
    projeto: 'PNLD EFAF',
    anoSerie: '6º Ano',
    unidade: 'U2',
    capitulo: 'C4',
    livro: 'LE',
    etapa: 'P0',
    revisor: 'CAMILA',
    tipoPrestador: 'REVISOR',
    statusMaterial: 'Validado',
    quantidadePaginas: 18,
    valorPorPagina: 8.0,
    valorTotal: 144.0,
    dataEnvio: '2026-05-04',
    dataEntregaEstipulada: '2026-05-10',
    dataRecebimento: '2026-05-08',
    statusPagamento: 'Efetuado',
    dataPagamento: '2026-06-10',
    observacoes: '',
  },
  {
    materia: 'Matemática',
    retranca: 'MATEMÁTICA_LE_7º ANO_UN3_CAP5',
    projeto: 'PNLD EFAF',
    anoSerie: '7º Ano',
    unidade: 'U3',
    capitulo: 'C5',
    livro: 'LE',
    etapa: 'P1',
    revisor: 'MARCELA',
    tipoPrestador: 'REVISOR',
    statusMaterial: 'Validado',
    quantidadePaginas: 32,
    valorPorPagina: 11.73,
    valorTotal: 375.36,
    dataEnvio: '2026-06-10',
    dataEntregaEstipulada: '2026-06-15',
    dataRecebimento: '2026-06-13',
    statusPagamento: 'Efetuado',
    dataPagamento: '2026-07-05',
    observacoes: '',
  },
  {
    materia: 'Língua Portuguesa',
    retranca: 'LÍNGUA PORTUGUESA_LE_8º ANO_UN2_CAP3',
    projeto: 'PNLD EFAF',
    anoSerie: '8º Ano',
    unidade: 'U2',
    capitulo: 'C3',
    livro: 'LE',
    etapa: 'P1',
    revisor: 'BUREAU EDITORIAL ALFA',
    tipoPrestador: 'BUREAU',
    statusMaterial: 'Validado',
    quantidadePaginas: 48,
    valorPorPagina: 17.83,
    valorTotal: 855.84,
    dataEnvio: '2026-07-06',
    dataEntregaEstipulada: '2026-07-10',
    dataRecebimento: '2026-07-09',
    statusPagamento: 'Efetuado',
    dataPagamento: '2026-08-05',
    observacoes: 'Revisão integral com cotejo de gabarito.',
  },
  {
    materia: 'Ciências',
    retranca: 'CIÊNCIAS_MP_9º ANO_UN4_CAP7',
    projeto: 'PNLD EFAF',
    anoSerie: '9º Ano',
    unidade: 'U4',
    capitulo: 'C7',
    livro: 'MP',
    etapa: 'P2',
    revisor: 'BUREAU EDITORIAL ALFA',
    tipoPrestador: 'BUREAU',
    statusMaterial: 'Validado',
    quantidadePaginas: 64,
    valorPorPagina: 14.3,
    valorTotal: 915.2,
    dataEnvio: '2026-08-03',
    dataEntregaEstipulada: '2026-08-06',
    dataRecebimento: '2026-08-04',
    statusPagamento: 'Efetuado',
    dataPagamento: '2026-09-04',
    observacoes: '',
  },
  {
    materia: 'Geografia',
    retranca: 'GEOGRAFIA_MP_7º ANO_UN3_CAP6',
    projeto: 'PNLD EFAF',
    anoSerie: '7º Ano',
    unidade: 'U3',
    capitulo: 'C6',
    livro: 'MP',
    etapa: 'P2',
    revisor: 'LUCAS',
    tipoPrestador: 'REVISOR',
    statusMaterial: 'Validado',
    quantidadePaginas: 28,
    valorPorPagina: 8.09,
    valorTotal: 226.52,
    dataEnvio: '2026-08-12',
    dataEntregaEstipulada: '2026-08-15',
    dataRecebimento: '2026-08-14',
    statusPagamento: 'Efetuado',
    dataPagamento: '2026-09-04',
    observacoes: '',
  },
  {
    materia: 'Matemática',
    retranca: 'MATEMÁTICA_LE_8º ANO_UN4_CAP8',
    projeto: 'PNLD EFAF',
    anoSerie: '8º Ano',
    unidade: 'U4',
    capitulo: 'C8',
    livro: 'LE',
    etapa: 'P3',
    revisor: 'BUREAU TEXTO VIVO',
    tipoPrestador: 'BUREAU',
    statusMaterial: 'Validado',
    quantidadePaginas: 52,
    valorPorPagina: 12.1,
    valorTotal: 629.2,
    dataEnvio: '2026-09-02',
    dataEntregaEstipulada: '2026-09-04',
    dataRecebimento: '2026-09-03',
    statusPagamento: 'Agendado',
    dataPagamento: '2026-09-30',
    observacoes: 'Aguardando fechamento mensal.',
  },
  {
    materia: 'Arte',
    retranca: 'ARTE_LE_6º ANO_UN1_SUMARIO',
    projeto: 'PNLD EFAF',
    anoSerie: '6º Ano',
    unidade: 'U1',
    capitulo: 'SUMÁRIO',
    livro: 'LE',
    etapa: 'BATIDA SUMÁRIO',
    revisor: 'BUREAU EDITORIAL ALFA',
    tipoPrestador: 'BUREAU',
    statusMaterial: 'Recebido',
    quantidadePaginas: 40,
    valorPorPagina: 5.0,
    valorTotal: 200.0,
    dataEnvio: '2026-09-14',
    dataEntregaEstipulada: '2026-09-16',
    dataRecebimento: '2026-09-15',
    statusPagamento: 'Pendente',
    dataPagamento: '',
    observacoes: 'Conferência de paginação final pendente de validação.',
  },
  {
    materia: 'Língua Portuguesa',
    retranca: 'LÍNGUA PORTUGUESA_LE_9º ANO_UN4_CAP8',
    projeto: 'PNLD EFAF',
    anoSerie: '9º Ano',
    unidade: 'U4',
    capitulo: 'C8',
    livro: 'LE',
    etapa: 'BATIDA PDF',
    revisor: 'PATRICIA',
    tipoPrestador: 'REVISOR',
    statusMaterial: 'Enviado',
    quantidadePaginas: 24,
    valorPorPagina: 5.0,
    valorTotal: 120.0,
    dataEnvio: '2026-09-24',
    dataEntregaEstipulada: '2026-09-28',
    dataRecebimento: '',
    statusPagamento: 'Pendente',
    dataPagamento: '',
    observacoes: 'Em revisão final.',
  },
];
