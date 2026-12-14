import { EditorialRecord, Etapa, ETAPAS, TipoPrestador } from '../types/editorial';
import { computeLeadTime, diffCalendarDays, formatMonthBR, isDeliveredOnTime } from './editorialUtils';

export interface OverviewMetrics {
  totalPaginas: number;
  valorTotalPago: number;
  valorTotalContratado: number;
  entregasNoPrazoPct: number;
  entregasAvaliadasCount: number;
  materiaisValidados: number;
  totalMateriais: number;
  valorMedioPorPagina: number;
  revisoresUnicos: number;
  tempoMedioDiasCorridos: number;
  tempoMedianoDiasCorridos: number;
  tempoMedioDiasUteis: number;
  paginasPorDia: number;
  primeiroEnvio: string;
  ultimoRecebimento: string;
  periodoDias: number;
}

export interface GroupComparisonRow {
  tipo: TipoPrestador;
  materiais: number;
  paginas: number;
  participacaoPaginasPct: number;
  valorTotal: number;
  valorPorPagina: number;
  tempoMedioDiasCorridos: number;
  tempoMedioDiasUteis: number;
  paginasPorDia: number;
  entregasNoPrazoPct: number;
}

export interface MonthlyGroupSeries {
  monthKey: string; // YYYY-MM
  label: string; // abr/26
  bureauPaginas: number;
  revisoresPaginas: number;
  totalPaginas: number;
}

export interface MonthlyStageSeries {
  monthKey: string;
  label: string;
  byEtapa: Record<Etapa, number>;
  totalPaginas: number;
}

export interface MonthlyReviewerSeries {
  monthKey: string;
  label: string;
  revisoresAtivos: number;
  paginasRevisores: number;
}

export interface ReviewerProductivitySummary {
  paginasPorRevisorMes: number;
  paginasPorRevisorDiaUtil: number;
}

export interface AnalyticsSnapshot {
  overview: OverviewMetrics;
  groupComparison: {
    bureau: GroupComparisonRow;
    revisores: GroupComparisonRow;
  };
  monthlyByGroup: MonthlyGroupSeries[];
  monthlyByStage: MonthlyStageSeries[];
  monthlyReviewers: MonthlyReviewerSeries[];
  reviewerProductivity: ReviewerProductivitySummary;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

function monthKeyFromRecord(rec: EditorialRecord): string {
  const ref = rec.dataRecebimento || rec.dataEnvio;
  return ref ? ref.slice(0, 7) : '';
}

function buildGroupMetrics(
  records: EditorialRecord[],
  tipo: TipoPrestador,
  totalPagesAll: number,
  periodDays: number,
): GroupComparisonRow {
  const groupRecs = records.filter((r) => r.tipoPrestador === tipo);
  const materiais = groupRecs.length;
  const paginas = groupRecs.reduce((sum, r) => sum + r.quantidadePaginas, 0);
  const valorTotal = groupRecs.reduce((sum, r) => sum + r.valorTotal, 0);
  const valorPorPagina = paginas > 0 ? valorTotal / paginas : 0;
  const participacaoPaginasPct = totalPagesAll > 0 ? (paginas / totalPagesAll) * 100 : 0;

  const leadCorridos: number[] = [];
  const leadUteis: number[] = [];
  let onTimeCount = 0;
  let evaluatedCount = 0;

  for (const r of groupRecs) {
    const lt = computeLeadTime(r);
    if (lt.diasCorridos !== null) leadCorridos.push(lt.diasCorridos);
    if (lt.diasUteis !== null) leadUteis.push(lt.diasUteis);
    const onTime = isDeliveredOnTime(r);
    if (onTime !== null) {
      evaluatedCount += 1;
      if (onTime) onTimeCount += 1;
    }
  }

  const tempoMedioDiasCorridos =
    leadCorridos.length > 0 ? leadCorridos.reduce((a, b) => a + b, 0) / leadCorridos.length : 0;
  const tempoMedioDiasUteis =
    leadUteis.length > 0 ? leadUteis.reduce((a, b) => a + b, 0) / leadUteis.length : 0;
  const paginasPorDia = periodDays > 0 ? paginas / periodDays : paginas;
  const entregasNoPrazoPct = evaluatedCount > 0 ? (onTimeCount / evaluatedCount) * 100 : 0;

  return {
    tipo,
    materiais,
    paginas,
    participacaoPaginasPct,
    valorTotal,
    valorPorPagina,
    tempoMedioDiasCorridos,
    tempoMedioDiasUteis,
    paginasPorDia,
    entregasNoPrazoPct,
  };
}

export function computeAnalytics(
  allRecords: EditorialRecord[],
  stageForGroupComparison: Etapa | 'TODAS' = 'TODAS',
): AnalyticsSnapshot {
  const activeRecords = allRecords.filter((r) => r.statusMaterial !== 'Cancelado');

  const totalPaginas = activeRecords.reduce((sum, r) => sum + r.quantidadePaginas, 0);
  const valorTotalContratado = activeRecords.reduce((sum, r) => sum + r.valorTotal, 0);
  const valorTotalPago = activeRecords
    .filter((r) => r.statusPagamento === 'Efetuado')
    .reduce((sum, r) => sum + r.valorTotal, 0);

  const materiaisValidados = activeRecords.filter((r) => r.statusMaterial === 'Validado').length;
  const valorMedioPorPagina = totalPaginas > 0 ? valorTotalContratado / totalPaginas : 0;

  const revisoresIndividuais = new Set(
    activeRecords
      .filter((r) => r.tipoPrestador === 'REVISOR' && r.revisor.trim().length > 0)
      .map((r) => r.revisor.trim().toUpperCase()),
  );

  const leadCorridosAll: number[] = [];
  const leadUteisAll: number[] = [];
  let onTimeTotal = 0;
  let evaluatedTotal = 0;

  let primeiroEnvio = '';
  let ultimoRecebimento = '';

  for (const r of activeRecords) {
    if (r.dataEnvio && (!primeiroEnvio || r.dataEnvio < primeiroEnvio)) {
      primeiroEnvio = r.dataEnvio;
    }
    if (r.dataRecebimento && (!ultimoRecebimento || r.dataRecebimento > ultimoRecebimento)) {
      ultimoRecebimento = r.dataRecebimento;
    }
    const lt = computeLeadTime(r);
    if (lt.diasCorridos !== null) leadCorridosAll.push(lt.diasCorridos);
    if (lt.diasUteis !== null) leadUteisAll.push(lt.diasUteis);
    const onTime = isDeliveredOnTime(r);
    if (onTime !== null) {
      evaluatedTotal += 1;
      if (onTime) onTimeTotal += 1;
    }
  }

  const endDateForPeriod =
    ultimoRecebimento ||
    activeRecords.reduce((max, r) => (r.dataEntregaEstipulada > max ? r.dataEntregaEstipulada : max), '');
  const rawSpan = primeiroEnvio && endDateForPeriod ? diffCalendarDays(primeiroEnvio, endDateForPeriod) : null;
  const periodoDias = rawSpan !== null && rawSpan > 0 ? rawSpan : activeRecords.length > 0 ? 1 : 0;

  const overview: OverviewMetrics = {
    totalPaginas,
    valorTotalPago,
    valorTotalContratado,
    entregasNoPrazoPct: evaluatedTotal > 0 ? (onTimeTotal / evaluatedTotal) * 100 : 0,
    entregasAvaliadasCount: evaluatedTotal,
    materiaisValidados,
    totalMateriais: activeRecords.length,
    valorMedioPorPagina,
    revisoresUnicos: revisoresIndividuais.size,
    tempoMedioDiasCorridos:
      leadCorridosAll.length > 0
        ? leadCorridosAll.reduce((a, b) => a + b, 0) / leadCorridosAll.length
        : 0,
    tempoMedianoDiasCorridos: median(leadCorridosAll),
    tempoMedioDiasUteis:
      leadUteisAll.length > 0 ? leadUteisAll.reduce((a, b) => a + b, 0) / leadUteisAll.length : 0,
    paginasPorDia: periodoDias > 0 ? totalPaginas / periodoDias : 0,
    primeiroEnvio,
    ultimoRecebimento,
    periodoDias,
  };

  // Comparativo por grupo (all or filtered by stage)
  const stageRecords =
    stageForGroupComparison === 'TODAS'
      ? activeRecords
      : activeRecords.filter((r) => r.etapa === stageForGroupComparison);
  const stagePagesTotal = stageRecords.reduce((s, r) => s + r.quantidadePaginas, 0);
  const stageFirst = stageRecords.reduce((min, r) => (!min || r.dataEnvio < min ? r.dataEnvio : min), '');
  const stageLast = stageRecords.reduce(
    (max, r) => ((r.dataRecebimento || r.dataEnvio) > max ? r.dataRecebimento || r.dataEnvio : max),
    '',
  );
  const stageDaysRaw = stageFirst && stageLast ? diffCalendarDays(stageFirst, stageLast) : null;
  const stagePeriodDays = stageDaysRaw !== null && stageDaysRaw > 0 ? stageDaysRaw : stageRecords.length > 0 ? 1 : 0;

  const groupComparison = {
    bureau: buildGroupMetrics(stageRecords, 'BUREAU', stagePagesTotal, stagePeriodDays),
    revisores: buildGroupMetrics(stageRecords, 'REVISOR', stagePagesTotal, stagePeriodDays),
  };

  // Monthly grouping
  const monthKeys = Array.from(
    new Set(activeRecords.map(monthKeyFromRecord).filter((k) => /^\d{4}-\d{2}$/.test(k))),
  ).sort();

  const monthlyByGroup: MonthlyGroupSeries[] = monthKeys.map((mk) => {
    const recs = activeRecords.filter((r) => monthKeyFromRecord(r) === mk);
    const bureauPaginas = recs
      .filter((r) => r.tipoPrestador === 'BUREAU')
      .reduce((s, r) => s + r.quantidadePaginas, 0);
    const revisoresPaginas = recs
      .filter((r) => r.tipoPrestador === 'REVISOR')
      .reduce((s, r) => s + r.quantidadePaginas, 0);
    return {
      monthKey: mk,
      label: formatMonthBR(mk),
      bureauPaginas,
      revisoresPaginas,
      totalPaginas: bureauPaginas + revisoresPaginas,
    };
  });

  const monthlyByStage: MonthlyStageSeries[] = monthKeys.map((mk) => {
    const recs = activeRecords.filter((r) => monthKeyFromRecord(r) === mk);
    const byEtapa = {} as Record<Etapa, number>;
    for (const et of ETAPAS) {
      byEtapa[et] = 0;
    }
    let total = 0;
    for (const r of recs) {
      byEtapa[r.etapa] = (byEtapa[r.etapa] || 0) + r.quantidadePaginas;
      total += r.quantidadePaginas;
    }
    return {
      monthKey: mk,
      label: formatMonthBR(mk),
      byEtapa,
      totalPaginas: total,
    };
  });

  const monthlyReviewers: MonthlyReviewerSeries[] = monthKeys.map((mk) => {
    const recs = activeRecords.filter(
      (r) => monthKeyFromRecord(r) === mk && r.tipoPrestador === 'REVISOR',
    );
    const activeSet = new Set(recs.map((r) => r.revisor.trim().toUpperCase()).filter(Boolean));
    const paginasRevisores = recs.reduce((s, r) => s + r.quantidadePaginas, 0);
    return {
      monthKey: mk,
      label: formatMonthBR(mk),
      revisoresAtivos: activeSet.size,
      paginasRevisores,
    };
  });

  const activeMonthsWithReviewers = monthlyReviewers.filter((m) => m.revisoresAtivos > 0);
  const paginasPorRevisorMes =
    activeMonthsWithReviewers.length > 0
      ? activeMonthsWithReviewers.reduce((sum, m) => sum + m.paginasRevisores / m.revisoresAtivos, 0) /
        activeMonthsWithReviewers.length
      : 0;
  // Standard ~22 business days per month
  const paginasPorRevisorDiaUtil = paginasPorRevisorMes / 22;

  return {
    overview,
    groupComparison,
    monthlyByGroup,
    monthlyByStage,
    monthlyReviewers,
    reviewerProductivity: {
      paginasPorRevisorMes,
      paginasPorRevisorDiaUtil,
    },
  };
}
