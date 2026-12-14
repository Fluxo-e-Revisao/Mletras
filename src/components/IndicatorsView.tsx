import React, { useMemo, useState } from 'react';
import { BarChart3, Building2, Users } from 'lucide-react';
import { EditorialRecord, Etapa, ETAPAS } from '../types/editorial';
import { computeAnalytics } from '../lib/analyticsEngine';
import { formatBRL, formatDateBR, formatNumberBR } from '../lib/editorialUtils';

interface IndicatorsViewProps {
  records: EditorialRecord[];
  onLoadSampleData?: () => Promise<void>;
  canEdit: boolean;
}

const STAGE_COLORS: Record<Etapa, string> = {
  P0: '#94A3B8',
  P1: '#1E3A8A',
  P2: '#DC2626',
  P3: '#F97316',
  P4: '#FACC15',
  'BATIDA PDF': '#0D9488',
  'BATIDAS AVULSAS': '#38BDF8',
  'BATIDA SUMÁRIO': '#065F46',
};

const STAGE_TEXT_DARK: Record<Etapa, boolean> = {
  P0: true,
  P1: false,
  P2: false,
  P3: false,
  P4: true,
  'BATIDA PDF': false,
  'BATIDAS AVULSAS': true,
  'BATIDA SUMÁRIO': false,
};

function niceCeiling(maxVal: number): number {
  if (maxVal <= 0) return 10;
  const pow = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const norm = maxVal / pow;
  let niceNorm = 10;
  if (norm <= 1.2) niceNorm = 1.2;
  else if (norm <= 1.5) niceNorm = 1.5;
  else if (norm <= 2) niceNorm = 2;
  else if (norm <= 2.5) niceNorm = 2.5;
  else if (norm <= 3) niceNorm = 3;
  else if (norm <= 4) niceNorm = 4;
  else if (norm <= 5) niceNorm = 5;
  else if (norm <= 6) niceNorm = 6;
  else if (norm <= 8) niceNorm = 8;
  return niceNorm * pow;
}

export const IndicatorsView: React.FC<IndicatorsViewProps> = ({
  records,
  onLoadSampleData,
  canEdit,
}) => {
  const [projectFilter, setProjectFilter] = useState<string>('TODOS');
  const [materiaFilter, setMateriaFilter] = useState<string>('TODAS');
  const [groupStageFilter, setGroupStageFilter] = useState<Etapa | 'TODAS'>('TODAS');
  const [hoveredGroupMonth, setHoveredGroupMonth] = useState<string | null>(null);
  const [hoveredStageMonth, setHoveredStageMonth] = useState<string | null>(null);
  const [hiddenStages, setHiddenStages] = useState<Set<Etapa>>(new Set());

  const projetos = useMemo(
    () => Array.from(new Set(records.map((r) => r.projeto).filter(Boolean))).sort(),
    [records],
  );
  const materias = useMemo(
    () => Array.from(new Set(records.map((r) => r.materia).filter(Boolean))).sort(),
    [records],
  );

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (projectFilter !== 'TODOS' && r.projeto !== projectFilter) return false;
      if (materiaFilter !== 'TODAS' && r.materia !== materiaFilter) return false;
      return true;
    });
  }, [records, projectFilter, materiaFilter]);

  const analytics = useMemo(
    () => computeAnalytics(filteredRecords, groupStageFilter),
    [filteredRecords, groupStageFilter],
  );

  const { overview, groupComparison, monthlyByGroup, monthlyByStage, monthlyReviewers, reviewerProductivity } =
    analytics;

  const maxGroupPages = useMemo(
    () => niceCeiling(Math.max(...monthlyByGroup.map((m) => m.totalPaginas), 0)),
    [monthlyByGroup],
  );

  const visibleStages = useMemo(
    () => ETAPAS.filter((e) => !hiddenStages.has(e)),
    [hiddenStages],
  );

  const maxStagePages = useMemo(() => {
    const totals = monthlyByStage.map((m) =>
      visibleStages.reduce((s, et) => s + (m.byEtapa[et] || 0), 0),
    );
    return niceCeiling(Math.max(...totals, 0));
  }, [monthlyByStage, visibleStages]);

  const maxActiveReviewers = useMemo(
    () => niceCeiling(Math.max(...monthlyReviewers.map((m) => m.revisoresAtivos), 0)),
    [monthlyReviewers],
  );

  const maxReviewerPages = useMemo(
    () => niceCeiling(Math.max(...monthlyReviewers.map((m) => m.paginasRevisores), 0)),
    [monthlyReviewers],
  );

  const toggleStageLegend = (etapa: Etapa) => {
    setHiddenStages((prev) => {
      const next = new Set(prev);
      if (next.has(etapa)) next.delete(etapa);
      else if (next.size < ETAPAS.length - 1) next.add(etapa);
      return next;
    });
  };

  if (records.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center max-w-xl mx-auto">
        <BarChart3 className="w-10 h-10 text-slate-300 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-900">Sem dados para gerar indicadores</h2>
        <p className="text-sm text-slate-500 mt-1 mb-6">
          Cadastre lançamentos na aba Gestão de Envios, importe uma planilha CSV ou carregue os dados de exemplo para visualizar os gráficos comparativos.
        </p>
        {canEdit && onLoadSampleData && (
          <button
            type="button"
            onClick={onLoadSampleData}
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            Carregar exemplo PNLD
          </button>
        )}
      </div>
    );
  }

  const { bureau, revisores } = groupComparison;
  const insightText =
    bureau.paginas === 0 && revisores.paginas === 0
      ? 'Sem dados para a etapa selecionada.'
      : `${
          revisores.paginas >= bureau.paginas
            ? 'Os revisores individuais concentram o maior volume de páginas'
            : 'O Bureau concentra o maior volume de páginas'
        }${
          bureau.paginas > 0 && revisores.paginas > 0
            ? `; ${
                bureau.paginasPorDia >= revisores.paginasPorDia
                  ? 'o Bureau apresenta maior produtividade diária'
                  : 'os revisores apresentam maior produtividade diária'
              } e ${
                bureau.entregasNoPrazoPct >= revisores.entregasNoPrazoPct
                  ? 'maior índice de entregas no prazo.'
                  : 'os revisores têm maior índice de entregas no prazo.'
              }`
            : '.'
        }`;

  return (
    <div className="space-y-8">
      {/* Header & Global Filters */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-blue-900 tracking-tight">
            Indicadores de desempenho operacional, financeiro e produtividade
          </h1>
          <div className="h-1 w-32 bg-red-500 mt-2 rounded-full" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filtrar indicadores por projeto"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-700"
          >
            <option value="TODOS">Todos os projetos</option>
            {projetos.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <select
            aria-label="Filtrar indicadores por matéria"
            value={materiaFilter}
            onChange={(e) => setMateriaFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-700"
          >
            <option value="TODAS">Todas as matérias</option>
            {materias.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Section 1: Visão Geral (PDF Page 2) */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-bold text-blue-900">Visão geral</h2>
          <span className="text-xs text-slate-500 font-mono-tabular">
            {formatNumberBR(overview.totalMateriais)} materiais ativos no recorte
          </span>
        </div>

        {/* 3 Dominant KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-blue-950 text-white text-xs font-semibold tracking-wide uppercase text-center py-2.5 px-4">
              Total de páginas revisadas
            </div>
            <div className="py-7 px-4 text-center">
              <div className="text-4xl font-extrabold text-blue-950 font-mono-tabular">
                {formatNumberBR(overview.totalPaginas)}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-blue-800 text-white text-xs font-semibold tracking-wide uppercase text-center py-2.5 px-4">
              Valor total pago
            </div>
            <div className="py-6 px-4 text-center">
              <div className="text-4xl font-extrabold text-blue-800 font-mono-tabular">
                {formatBRL(overview.valorTotalPago, 0)}
              </div>
              <div className="text-xs text-slate-500 mt-1 font-mono-tabular">
                Total contratado: {formatBRL(overview.valorTotalContratado, 2)}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-blue-600 text-white text-xs font-semibold tracking-wide uppercase text-center py-2.5 px-4">
              Entregas no prazo
            </div>
            <div className="py-6 px-4 text-center">
              <div className="text-4xl font-extrabold text-blue-700 font-mono-tabular">
                {formatNumberBR(overview.entregasNoPrazoPct, 1)}%
              </div>
              <div className="text-xs text-slate-500 mt-1 font-mono-tabular">
                {formatNumberBR(overview.entregasAvaliadasCount)} entregas recebidas avaliadas
              </div>
            </div>
          </div>
        </div>

        {/* 7 Secondary KPIs Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {[
            { label: 'Materiais validados', value: formatNumberBR(overview.materiaisValidados) },
            { label: 'Valor médio por página', value: formatBRL(overview.valorMedioPorPagina, 2) },
            { label: 'Revisores', value: formatNumberBR(overview.revisoresUnicos) },
            {
              label: 'Tempo médio (dias corridos)',
              value: formatNumberBR(overview.tempoMedioDiasCorridos, 2),
            },
            {
              label: 'Tempo mediano (dias corridos)',
              value: formatNumberBR(overview.tempoMedianoDiasCorridos, 1),
            },
            {
              label: 'Tempo médio (dias úteis)',
              value: formatNumberBR(overview.tempoMedioDiasUteis, 2),
            },
            { label: 'Páginas por dia', value: formatNumberBR(overview.paginasPorDia, 0) },
          ].map((item) => (
            <div
              key={item.label}
              className="bg-white border border-slate-200 rounded-xl p-3.5 text-center flex flex-col justify-between"
            >
              <span className="text-xs font-semibold text-blue-950 leading-snug">
                {item.label}
              </span>
              <span className="text-xl font-bold text-red-500 font-mono-tabular mt-3">
                {item.value}
              </span>
            </div>
          ))}
        </div>

        {/* Period Timeline */}
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-4">
          <div className="flex items-center gap-4">
            <div className="w-3 h-3 rounded-full bg-blue-700 shrink-0" />
            <div className="h-0.5 flex-1 bg-blue-700/80" />
            <div className="w-3 h-3 rounded-full bg-blue-700 shrink-0" />
          </div>
          <div className="flex items-center justify-between text-xs mt-2">
            <div>
              <span className="font-semibold text-blue-900 uppercase tracking-wide block">
                Primeiro envio
              </span>
              <span className="font-mono-tabular text-slate-700">
                {overview.primeiroEnvio ? formatDateBR(overview.primeiroEnvio) : '—'}
              </span>
            </div>
            <span className="text-slate-500 font-mono-tabular">
              Janela operacional: {formatNumberBR(overview.periodoDias)} dias corridos
            </span>
            <div className="text-right">
              <span className="font-semibold text-blue-900 uppercase tracking-wide block">
                Último recebimento
              </span>
              <span className="font-mono-tabular text-slate-700">
                {overview.ultimoRecebimento ? formatDateBR(overview.ultimoRecebimento) : 'Em andamento'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Comparativo por Grupo Bureau x Revisores (PDF Pages 3-12) */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-blue-900">
              Comparativo por grupo: Bureau e Revisores
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Alterne entre todas as provas ou filtre por uma etapa específica (P0 a Batida Sumário).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['TODAS', ...ETAPAS] as Array<Etapa | 'TODAS'>).map((et) => (
              <button
                key={et}
                type="button"
                onClick={() => setGroupStageFilter(et)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  groupStageFilter === et
                    ? 'bg-blue-800 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {et === 'TODAS' ? 'Todas as provas' : et}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr>
                <th className="py-3 px-4 text-left text-xs font-bold uppercase tracking-wider bg-blue-950 text-white rounded-tl-lg">
                  Indicador
                </th>
                <th className="py-3 px-4 text-center text-xs font-bold uppercase tracking-wider bg-blue-800 text-white">
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="w-4 h-4" />
                    Bureau
                  </span>
                </th>
                <th className="py-3 px-4 text-center text-xs font-bold uppercase tracking-wider bg-blue-600 text-white rounded-tr-lg">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-4 h-4" />
                    Revisores individuais
                  </span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {[
                {
                  label: 'Materiais',
                  b: bureau.materiais > 0 ? formatNumberBR(bureau.materiais) : '—',
                  r: revisores.materiais > 0 ? formatNumberBR(revisores.materiais) : '—',
                },
                {
                  label: 'Páginas',
                  b: bureau.paginas > 0 ? formatNumberBR(bureau.paginas) : '—',
                  r: revisores.paginas > 0 ? formatNumberBR(revisores.paginas) : '—',
                },
                {
                  label: 'Participação nas páginas',
                  b: bureau.paginas > 0 ? `${formatNumberBR(bureau.participacaoPaginasPct, 1)}%` : '—',
                  r: revisores.paginas > 0 ? `${formatNumberBR(revisores.participacaoPaginasPct, 1)}%` : '—',
                },
                {
                  label: 'Valor total',
                  b: bureau.materiais > 0 ? formatBRL(bureau.valorTotal, 0) : '—',
                  r: revisores.materiais > 0 ? formatBRL(revisores.valorTotal, 0) : '—',
                },
                {
                  label: 'Valor médio por página',
                  b: bureau.paginas > 0 ? formatBRL(bureau.valorPorPagina, 2) : '—',
                  r: revisores.paginas > 0 ? formatBRL(revisores.valorPorPagina, 2) : '—',
                },
                {
                  label: 'Tempo médio (dias corridos)',
                  b: bureau.materiais > 0 ? formatNumberBR(bureau.tempoMedioDiasCorridos, 2) : '—',
                  r: revisores.materiais > 0 ? formatNumberBR(revisores.tempoMedioDiasCorridos, 2) : '—',
                },
                {
                  label: 'Tempo médio (dias úteis)',
                  b: bureau.materiais > 0 ? formatNumberBR(bureau.tempoMedioDiasUteis, 2) : '—',
                  r: revisores.materiais > 0 ? formatNumberBR(revisores.tempoMedioDiasUteis, 2) : '—',
                },
                {
                  label: 'Páginas por dia',
                  b: bureau.paginas > 0 ? formatNumberBR(bureau.paginasPorDia, 1) : '—',
                  r: revisores.paginas > 0 ? formatNumberBR(revisores.paginasPorDia, 1) : '—',
                },
                {
                  label: 'Entregas no prazo',
                  b: bureau.materiais > 0 ? `${formatNumberBR(bureau.entregasNoPrazoPct, 1)}%` : '—',
                  r: revisores.materiais > 0 ? `${formatNumberBR(revisores.entregasNoPrazoPct, 1)}%` : '—',
                },
              ].map((row, idx) => (
                <tr key={row.label} className={idx % 2 === 0 ? 'bg-slate-50/60' : 'bg-white'}>
                  <td className="py-3 px-4 font-semibold text-blue-950">{row.label}</td>
                  <td className="py-3 px-4 text-center font-bold text-blue-900 font-mono-tabular">
                    {row.b}
                  </td>
                  <td className="py-3 px-4 text-center font-bold text-blue-700 font-mono-tabular">
                    {row.r}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="text-xs text-slate-600 text-center pt-1">{insightText}</p>
      </section>

      {/* Section 3: Páginas por Responsável Mensal (PDF Page 13) */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-blue-900">
              Páginas por responsável: Bureau x Revisores
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Volume mensal comparado entre entregas do Bureau e dos Revisores individuais.
            </p>
          </div>
          <div className="flex items-center gap-5 text-xs font-medium text-slate-700">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-red-500 inline-block" />
              Bureau
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-blue-700 inline-block" />
              Revisores
            </span>
          </div>
        </div>

        {monthlyByGroup.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">Sem dados mensais para exibir.</p>
        ) : (
          <div className="relative pt-4">
            <div className="grid grid-cols-[56px_1fr] gap-3">
              {/* Y-Axis */}
              <div className="h-72 flex flex-col justify-between text-right text-[11px] font-mono-tabular text-slate-500 pr-1">
                <span>{formatNumberBR(maxGroupPages)}</span>
                <span>{formatNumberBR(Math.round(maxGroupPages * 0.75))}</span>
                <span>{formatNumberBR(Math.round(maxGroupPages * 0.5))}</span>
                <span>{formatNumberBR(Math.round(maxGroupPages * 0.25))}</span>
                <span>0</span>
              </div>

              {/* Plot Area */}
              <div className="relative h-72 border-b border-slate-300 flex items-end justify-around gap-3 px-2">
                {[0.25, 0.5, 0.75, 1].map((pct) => (
                  <div
                    key={pct}
                    className="absolute left-0 right-0 border-t border-slate-100 pointer-events-none"
                    style={{ bottom: `${pct * 100}%` }}
                  />
                ))}

                {monthlyByGroup.map((m) => {
                  const bureauH = (m.bureauPaginas / maxGroupPages) * 100;
                  const revH = (m.revisoresPaginas / maxGroupPages) * 100;
                  const isHovered = hoveredGroupMonth === m.monthKey;
                  return (
                    <div
                      key={m.monthKey}
                      onMouseEnter={() => setHoveredGroupMonth(m.monthKey)}
                      onMouseLeave={() => setHoveredGroupMonth(null)}
                      className="relative flex-1 max-w-[96px] h-full flex flex-col justify-end items-center group"
                    >
                      {isHovered && (
                        <div className="absolute -top-2 -translate-y-full z-20 bg-slate-900 text-white text-[11px] rounded-lg px-3 py-2 shadow-lg whitespace-nowrap pointer-events-none font-mono-tabular">
                          <div className="font-bold mb-1">{m.label} · Total {formatNumberBR(m.totalPaginas)} págs</div>
                          <div>Revisores: {formatNumberBR(m.revisoresPaginas)}</div>
                          <div>Bureau: {formatNumberBR(m.bureauPaginas)}</div>
                        </div>
                      )}
                      <div className="w-full flex flex-col justify-end h-full">
                        {m.revisoresPaginas > 0 && (
                          <div
                            className={`w-full bg-blue-700 text-white flex items-center justify-center text-[11px] font-mono-tabular font-semibold transition-opacity ${
                              m.bureauPaginas === 0 ? 'rounded-t-md' : 'rounded-t-md'
                            }`}
                            style={{ height: `${Math.max(revH, 2)}%` }}
                          >
                            {revH > 9 ? formatNumberBR(m.revisoresPaginas) : ''}
                          </div>
                        )}
                        {m.bureauPaginas > 0 && (
                          <div
                            className={`w-full bg-red-500 text-white flex items-center justify-center text-[11px] font-mono-tabular font-semibold ${
                              m.revisoresPaginas === 0 ? 'rounded-t-md' : ''
                            }`}
                            style={{ height: `${Math.max(bureauH, 2)}%` }}
                          >
                            {bureauH > 9 ? formatNumberBR(m.bureauPaginas) : ''}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="grid grid-cols-[56px_1fr] gap-3 mt-2">
              <div />
              <div className="flex items-center justify-around gap-3 px-2">
                {monthlyByGroup.map((m) => (
                  <div
                    key={m.monthKey}
                    className="flex-1 max-w-[96px] text-center text-xs font-medium text-slate-700"
                  >
                    {m.label}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Section 4: Páginas Revisadas por Mês e Etapa (PDF Page 14) */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-blue-900">
              Páginas revisadas por mês e etapa
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Clique em uma etapa na legenda para isolar ou ocultar séries no gráfico.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {ETAPAS.map((et) => {
              const hidden = hiddenStages.has(et);
              return (
                <button
                  key={et}
                  type="button"
                  onClick={() => toggleStageLegend(et)}
                  className={`inline-flex items-center gap-1.5 text-xs font-medium transition-opacity whitespace-nowrap shrink-0 ${
                    hidden ? 'opacity-35 line-through text-slate-400' : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full inline-block"
                    style={{ backgroundColor: STAGE_COLORS[et] }}
                  />
                  {et}
                </button>
              );
            })}
          </div>
        </div>

        {monthlyByStage.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">Sem dados mensais para exibir.</p>
        ) : (
          <div className="relative pt-4">
            <div className="grid grid-cols-[56px_1fr] gap-3">
              <div className="h-72 flex flex-col justify-between text-right text-[11px] font-mono-tabular text-slate-500 pr-1">
                <span>{formatNumberBR(maxStagePages)}</span>
                <span>{formatNumberBR(Math.round(maxStagePages * 0.75))}</span>
                <span>{formatNumberBR(Math.round(maxStagePages * 0.5))}</span>
                <span>{formatNumberBR(Math.round(maxStagePages * 0.25))}</span>
                <span>0</span>
              </div>

              <div className="relative h-72 border-b border-slate-300 flex items-end justify-around gap-3 px-2">
                {[0.25, 0.5, 0.75, 1].map((pct) => (
                  <div
                    key={pct}
                    className="absolute left-0 right-0 border-t border-slate-100 pointer-events-none"
                    style={{ bottom: `${pct * 100}%` }}
                  />
                ))}

                {monthlyByStage.map((m) => {
                  const stageListTopDown = [...visibleStages].reverse();
                  const monthTotalVisible = visibleStages.reduce(
                    (s, et) => s + (m.byEtapa[et] || 0),
                    0,
                  );
                  const isHovered = hoveredStageMonth === m.monthKey;
                  const topActiveEtapa = stageListTopDown.find((et) => (m.byEtapa[et] || 0) > 0);

                  return (
                    <div
                      key={m.monthKey}
                      onMouseEnter={() => setHoveredStageMonth(m.monthKey)}
                      onMouseLeave={() => setHoveredStageMonth(null)}
                      className="relative flex-1 max-w-[96px] h-full flex flex-col justify-end items-center"
                    >
                      {isHovered && (
                        <div className="absolute -top-2 -translate-y-full z-20 bg-slate-900 text-white text-[11px] rounded-lg px-3 py-2 shadow-lg whitespace-nowrap pointer-events-none font-mono-tabular">
                          <div className="font-bold mb-1">
                            {m.label} · {formatNumberBR(monthTotalVisible)} págs
                          </div>
                          {visibleStages
                            .filter((et) => m.byEtapa[et] > 0)
                            .map((et) => (
                              <div key={et} className="flex items-center justify-between gap-4">
                                <span>{et}</span>
                                <span>{formatNumberBR(m.byEtapa[et])}</span>
                              </div>
                            ))}
                        </div>
                      )}
                      <div className="w-full flex flex-col justify-end h-full">
                        {stageListTopDown.map((et) => {
                          const val = m.byEtapa[et] || 0;
                          if (val <= 0) return null;
                          const pct = (val / maxStagePages) * 100;
                          const isTop = et === topActiveEtapa;
                          return (
                            <div
                              key={et}
                              style={{
                                height: `${Math.max(pct, 2)}%`,
                                backgroundColor: STAGE_COLORS[et],
                              }}
                              className={`w-full flex items-center justify-center text-[10px] font-mono-tabular font-semibold ${
                                STAGE_TEXT_DARK[et] ? 'text-slate-900' : 'text-white'
                              } ${isTop ? 'rounded-t-md' : ''}`}
                            >
                              {pct > 9 ? formatNumberBR(val) : ''}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="grid grid-cols-[56px_1fr] gap-3 mt-2">
              <div />
              <div className="flex items-center justify-around gap-3 px-2">
                {monthlyByStage.map((m) => (
                  <div
                    key={m.monthKey}
                    className="flex-1 max-w-[96px] text-center text-xs font-medium text-slate-700"
                  >
                    {m.label}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Section 5: Revisores por Mês + Páginas por Revisores + Produtividade (PDF Pages 15, 16, 17) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-blue-900">Revisores ativos por mês</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Quantidade de revisores individuais com entregas no período.
            </p>
          </div>
          <div className="grid grid-cols-[40px_1fr] gap-2 pt-2">
            <div className="h-52 flex flex-col justify-between text-right text-[11px] font-mono-tabular text-slate-500">
              <span>{formatNumberBR(maxActiveReviewers)}</span>
              <span>{formatNumberBR(Math.round(maxActiveReviewers / 2))}</span>
              <span>0</span>
            </div>
            <div className="relative h-52 border-b border-slate-300 flex items-end justify-around gap-2 px-1">
              {monthlyReviewers.map((m) => {
                const h = (m.revisoresAtivos / maxActiveReviewers) * 100;
                return (
                  <div
                    key={m.monthKey}
                    className="flex-1 max-w-[64px] h-full flex flex-col justify-end items-center"
                  >
                    {m.revisoresAtivos > 0 && (
                      <div
                        className="w-full bg-blue-700 text-white rounded-t-md flex items-start justify-center pt-1.5 text-[11px] font-mono-tabular font-semibold"
                        style={{ height: `${Math.max(h, 8)}%` }}
                      >
                        {m.revisoresAtivos}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="grid grid-cols-[40px_1fr] gap-2">
            <div />
            <div className="flex items-center justify-around gap-2 px-1">
              {monthlyReviewers.map((m) => (
                <div key={m.monthKey} className="flex-1 max-w-[64px] text-center text-xs text-slate-700">
                  {m.label}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-blue-900">Páginas por revisores por mês</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Total de {formatNumberBR(revisores.paginas)} páginas no período, somente revisores.
            </p>
          </div>
          <div className="grid grid-cols-[48px_1fr] gap-2 pt-2">
            <div className="h-52 flex flex-col justify-between text-right text-[11px] font-mono-tabular text-slate-500">
              <span>{formatNumberBR(maxReviewerPages)}</span>
              <span>{formatNumberBR(Math.round(maxReviewerPages / 2))}</span>
              <span>0</span>
            </div>
            <div className="relative h-52 border-b border-slate-300 flex items-end justify-around gap-2 px-1">
              {monthlyReviewers.map((m) => {
                const h = (m.paginasRevisores / maxReviewerPages) * 100;
                return (
                  <div
                    key={m.monthKey}
                    className="flex-1 max-w-[64px] h-full flex flex-col justify-end items-center"
                  >
                    {m.paginasRevisores > 0 && (
                      <div
                        className="w-full bg-blue-700 text-white rounded-t-md flex items-start justify-center pt-1.5 text-[10px] font-mono-tabular font-semibold"
                        style={{ height: `${Math.max(h, 8)}%` }}
                      >
                        {formatNumberBR(m.paginasRevisores)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="grid grid-cols-[48px_1fr] gap-2">
            <div />
            <div className="flex items-center justify-around gap-2 px-1">
              {monthlyReviewers.map((m) => (
                <div key={m.monthKey} className="flex-1 max-w-[64px] text-center text-xs text-slate-700">
                  {m.label}
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Produtividade média mensal/diária (PDF Page 17) */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-blue-900">Produtividade média mensal / diária</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Média simples das produtividades mensais (páginas do mês ÷ revisores ativos).
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-blue-950 text-white text-xs font-semibold uppercase tracking-wide text-center py-2.5 px-4">
              Páginas por revisor / mês
            </div>
            <div className="py-7 text-center text-4xl font-extrabold text-blue-950 font-mono-tabular">
              {formatNumberBR(reviewerProductivity.paginasPorRevisorMes, 2)}
            </div>
          </div>
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-blue-600 text-white text-xs font-semibold uppercase tracking-wide text-center py-2.5 px-4">
              Páginas por revisor / dia útil
            </div>
            <div className="py-7 text-center text-4xl font-extrabold text-blue-700 font-mono-tabular">
              {formatNumberBR(reviewerProductivity.paginasPorRevisorDiaUtil, 2)}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
