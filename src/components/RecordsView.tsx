import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns3,
  CreditCard,
  Download,
  FileSpreadsheet,
  LayoutList,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  EditorialRecord,
  ETAPAS,
  Etapa,
  TipoPrestador,
} from '../types/editorial';
import {
  computeLeadTime,
  diffCalendarDays,
  exportRecordsToCSV,
  formatBRL,
  formatDateBR,
  formatNumberBR,
  isDeliveredOnTime,
  isRecordOverdue,
  todayISO,
} from '../lib/editorialUtils';

interface RecordsViewProps {
  records: EditorialRecord[];
  loading: boolean;
  canEdit: boolean;
  onNewRecord: () => void;
  onEditRecord: (rec: EditorialRecord) => void;
  onDeleteRecord: (rec: EditorialRecord) => Promise<void>;
  onOpenReceiveModal: (rec: EditorialRecord) => void;
  onQuickValidate: (rec: EditorialRecord) => Promise<void>;
  onQuickPay: (rec: EditorialRecord) => Promise<void>;
  onBatchValidate: (recs: EditorialRecord[]) => Promise<void>;
  onBatchPay: (recs: EditorialRecord[]) => Promise<void>;
  onOpenCsvImport: () => void;
  onLoadSampleData: () => Promise<void>;
}

type QuickFilter =
  | 'todos'
  | 'em_aberto'
  | 'atrasados'
  | 'recebidos'
  | 'validados'
  | 'pgto_pendente';

type GridDensityMode = 'planilha' | 'resumo';

const PAGE_SIZE = 50;

function statusMaterialCellStyle(rec: EditorialRecord): {
  cellBg: string;
  textColor: string;
  label: string;
  icon: React.ReactNode;
} {
  const overdue = isRecordOverdue(rec);
  if (rec.statusMaterial === 'Validado') {
    return {
      cellBg: 'bg-emerald-50/90',
      textColor: 'text-emerald-800',
      label: 'Validado',
      icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
    };
  }
  if (rec.statusMaterial === 'Recebido') {
    return {
      cellBg: 'bg-blue-50/90',
      textColor: 'text-blue-800',
      label: 'Recebido',
      icon: <Check className="w-3.5 h-3.5 shrink-0" />,
    };
  }
  if (rec.statusMaterial === 'Cancelado') {
    return {
      cellBg: 'bg-slate-100',
      textColor: 'text-slate-500',
      label: 'Cancelado',
      icon: <Ban className="w-3.5 h-3.5 shrink-0" />,
    };
  }
  if (overdue || rec.statusMaterial === 'Atrasado') {
    return {
      cellBg: 'bg-red-50/95',
      textColor: 'text-red-700',
      label: 'Atrasado',
      icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" />,
    };
  }
  if (rec.statusMaterial === 'Em Revisão') {
    return {
      cellBg: 'bg-amber-50/90',
      textColor: 'text-amber-800',
      label: 'Em Revisão',
      icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
    };
  }
  return {
    cellBg: '',
    textColor: 'text-slate-800',
    label: 'Enviado',
    icon: <Send className="w-3.5 h-3.5 shrink-0" />,
  };
}

function livroCellStyle(livro: string): string {
  const up = livro.trim().toUpperCase();
  if (up === 'LE') return 'bg-purple-100/80 text-purple-950 font-bold';
  if (up === 'MP') return 'bg-indigo-100/80 text-indigo-950 font-bold';
  if (up === 'LP' || up === 'LA') return 'bg-teal-100/80 text-teal-950 font-bold';
  return 'bg-slate-100 text-slate-900 font-bold';
}

export const RecordsView: React.FC<RecordsViewProps> = ({
  records,
  loading,
  canEdit,
  onNewRecord,
  onEditRecord,
  onDeleteRecord,
  onOpenReceiveModal,
  onQuickValidate,
  onQuickPay,
  onBatchValidate,
  onBatchPay,
  onOpenCsvImport,
  onLoadSampleData,
}) => {
  const [search, setSearch] = useState('');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('todos');
  const [etapaFilter, setEtapaFilter] = useState<Etapa | 'TODAS'>('TODAS');
  const [tipoFilter, setTipoFilter] = useState<TipoPrestador | 'TODOS'>('TODOS');
  const [materiaFilter, setMateriaFilter] = useState<string>('TODAS');
  const [revisorFilter, setRevisorFilter] = useState<string>('TODOS');
  const [viewMode, setViewMode] = useState<GridDensityMode>('planilha');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [busyAction, setBusyAction] = useState(false);

  const materiasDisponiveis = useMemo(() => {
    const set = new Set(records.map((r) => r.materia).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [records]);

  const revisoresDisponiveis = useMemo(() => {
    const set = new Set(records.map((r) => r.revisor).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [records]);

  const queueCounts = useMemo(() => {
    const active = records.filter((r) => r.statusMaterial !== 'Cancelado');
    const emAberto = active.filter(
      (r) => r.statusMaterial === 'Enviado' || r.statusMaterial === 'Em Revisão',
    ).length;
    const atrasados = active.filter((r) => isRecordOverdue(r) && !r.dataRecebimento).length;
    const recebidos = active.filter((r) => r.statusMaterial === 'Recebido').length;
    const pgtoPendenteList = active.filter((r) => r.statusPagamento !== 'Efetuado');
    const pgtoPendenteValor = pgtoPendenteList.reduce((s, r) => s + r.valorTotal, 0);

    return {
      emAberto,
      atrasados,
      recebidos,
      pgtoPendenteCount: pgtoPendenteList.length,
      pgtoPendenteValor,
    };
  }, [records]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (quickFilter === 'em_aberto') {
        if (r.statusMaterial !== 'Enviado' && r.statusMaterial !== 'Em Revisão') return false;
      } else if (quickFilter === 'atrasados') {
        if (!isRecordOverdue(r) || r.dataRecebimento) return false;
      } else if (quickFilter === 'recebidos') {
        if (r.statusMaterial !== 'Recebido') return false;
      } else if (quickFilter === 'validados') {
        if (r.statusMaterial !== 'Validado') return false;
      } else if (quickFilter === 'pgto_pendente') {
        if (r.statusPagamento === 'Efetuado' || r.statusMaterial === 'Cancelado') return false;
      }

      if (etapaFilter !== 'TODAS' && r.etapa !== etapaFilter) return false;
      if (tipoFilter !== 'TODOS' && r.tipoPrestador !== tipoFilter) return false;
      if (materiaFilter !== 'TODAS' && r.materia !== materiaFilter) return false;
      if (revisorFilter !== 'TODOS' && r.revisor !== revisorFilter) return false;

      if (q) {
        const hay = `${r.retranca} ${r.materia} ${r.revisor} ${r.projeto} ${r.observacoes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, quickFilter, etapaFilter, tipoFilter, materiaFilter, revisorFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, currentPage]);

  const pageIds = paginated.map((r) => r.id);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));

  const toggleSelectAllPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedRecords = useMemo(
    () => records.filter((r) => selectedIds.has(r.id)),
    [records, selectedIds],
  );

  const handleBatchValidate = async () => {
    if (selectedRecords.length === 0) return;
    setBusyAction(true);
    try {
      await onBatchValidate(selectedRecords);
      setSelectedIds(new Set());
    } finally {
      setBusyAction(false);
    }
  };

  const handleBatchPay = async () => {
    if (selectedRecords.length === 0) return;
    setBusyAction(true);
    try {
      await onBatchPay(selectedRecords);
      setSelectedIds(new Set());
    } finally {
      setBusyAction(false);
    }
  };

  const refToday = todayISO();

  return (
    <div className="space-y-5">
      {/* 4 Actionable Queue Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => {
            setQuickFilter(quickFilter === 'em_aberto' ? 'todos' : 'em_aberto');
            setPage(1);
          }}
          className={`text-left p-4 rounded-xl border transition-colors bg-white ${
            quickFilter === 'em_aberto'
              ? 'border-blue-600 ring-2 ring-blue-600/15'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <span className="text-xs font-medium text-slate-500 block">Em aberto (em revisão)</span>
          <span className="text-2xl font-bold text-slate-900 font-mono-tabular mt-1 block">
            {formatNumberBR(queueCounts.emAberto)}
          </span>
          <span className="text-xs text-slate-500 mt-1 block">Materiais aguardando retorno</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setQuickFilter(quickFilter === 'atrasados' ? 'todos' : 'atrasados');
            setPage(1);
          }}
          className={`text-left p-4 rounded-xl border transition-colors bg-white ${
            quickFilter === 'atrasados'
              ? 'border-red-600 ring-2 ring-red-600/15'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <span className="text-xs font-medium text-slate-500 block">Prazo vencido</span>
          <span
            className={`text-2xl font-bold font-mono-tabular mt-1 block ${
              queueCounts.atrasados > 0 ? 'text-red-600' : 'text-slate-900'
            }`}
          >
            {formatNumberBR(queueCounts.atrasados)}
          </span>
          <span className="text-xs text-slate-500 mt-1 block">Sem recebimento após prazo</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setQuickFilter(quickFilter === 'recebidos' ? 'todos' : 'recebidos');
            setPage(1);
          }}
          className={`text-left p-4 rounded-xl border transition-colors bg-white ${
            quickFilter === 'recebidos'
              ? 'border-blue-600 ring-2 ring-blue-600/15'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <span className="text-xs font-medium text-slate-500 block">Recebidos para validar</span>
          <span className="text-2xl font-bold text-blue-700 font-mono-tabular mt-1 block">
            {formatNumberBR(queueCounts.recebidos)}
          </span>
          <span className="text-xs text-slate-500 mt-1 block">Prontos para conferência final</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setQuickFilter(quickFilter === 'pgto_pendente' ? 'todos' : 'pgto_pendente');
            setPage(1);
          }}
          className={`text-left p-4 rounded-xl border transition-colors bg-white ${
            quickFilter === 'pgto_pendente'
              ? 'border-amber-600 ring-2 ring-amber-600/15'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <span className="text-xs font-medium text-slate-500 block">Pagamentos em aberto</span>
          <span className="text-2xl font-bold text-slate-900 font-mono-tabular mt-1 block">
            {formatBRL(queueCounts.pgtoPendenteValor)}
          </span>
          <span className="text-xs text-slate-500 mt-1 block font-mono-tabular">
            {formatNumberBR(queueCounts.pgtoPendenteCount)} lançamentos pendentes
          </span>
        </button>
      </div>

      {/* Filters & Actions Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar por retranca, matéria, revisor..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar por matéria"
              value={materiaFilter}
              onChange={(e) => {
                setMateriaFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-700"
            >
              <option value="TODAS">Todas as matérias</option>
              {materiasDisponiveis.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por etapa"
              value={etapaFilter}
              onChange={(e) => {
                setEtapaFilter(e.target.value as Etapa | 'TODAS');
                setPage(1);
              }}
              className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-700"
            >
              <option value="TODAS">Todas as etapas</option>
              {ETAPAS.map((et) => (
                <option key={et} value={et}>
                  {et}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por revisor"
              value={revisorFilter}
              onChange={(e) => {
                setRevisorFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-700 max-w-[180px]"
            >
              <option value="TODOS">Todos os revisores</option>
              {revisoresDisponiveis.map((rev) => (
                <option key={rev} value={rev}>
                  {rev}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por tipo de prestador"
              value={tipoFilter}
              onChange={(e) => {
                setTipoFilter(e.target.value as TipoPrestador | 'TODOS');
                setPage(1);
              }}
              className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-700"
            >
              <option value="TODOS">Bureau + Revisores</option>
              <option value="BUREAU">Somente Bureau</option>
              <option value="REVISOR">Somente Revisores</option>
            </select>

            {canEdit && (
              <button
                type="button"
                onClick={onOpenCsvImport}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                Importar CSV
              </button>
            )}

            <button
              type="button"
              onClick={() => exportRecordsToCSV(filtered)}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
          </div>
        </div>

        {/* Segmented status tabs + Grid View Switcher + Batch actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['todos', 'Todos'],
                ['em_aberto', 'Em aberto'],
                ['atrasados', 'Atrasados'],
                ['recebidos', 'Recebidos'],
                ['validados', 'Validados'],
                ['pgto_pendente', 'Pgto. pendente'],
              ] as Array<[QuickFilter, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setQuickFilter(key);
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  quickFilter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {canEdit && selectedIds.size > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-600 font-mono-tabular">
                  {selectedIds.size} selecionados
                </span>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={handleBatchValidate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Validar em lote
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={handleBatchPay}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  Efetuar pgto. em lote
                </button>
              </div>
            )}

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('planilha')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'planilha'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Columns3 className="w-3.5 h-3.5" />
                Planilha dividida
              </button>
              <button
                type="button"
                onClick={() => setViewMode('resumo')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'resumo'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutList className="w-3.5 h-3.5" />
                Resumo
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main High-Density Editorial Table */}
      <div className="bg-white border border-slate-300 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-11 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center max-w-lg mx-auto">
            <FileSpreadsheet className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-900">
              {records.length === 0
                ? 'Nenhum envio editorial registrado ainda'
                : 'Nenhum registro corresponde aos filtros atuais'}
            </h3>
            <p className="text-sm text-slate-500 mt-1 mb-6">
              {records.length === 0
                ? 'Adicione o primeiro envio, importe sua planilha CSV ou carregue dados de exemplo PNLD para explorar os gráficos.'
                : 'Limpe os filtros ou ajuste a busca para visualizar outros materiais.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {records.length === 0 && canEdit && (
                <>
                  <button
                    type="button"
                    onClick={onNewRecord}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    Registrar primeiro envio
                  </button>
                  <button
                    type="button"
                    onClick={onOpenCsvImport}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <Upload className="w-4 h-4" />
                    Importar CSV
                  </button>
                  <button
                    type="button"
                    onClick={onLoadSampleData}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-blue-800 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 whitespace-nowrap shrink-0"
                  >
                    Carregar exemplo PNLD
                  </button>
                </>
              )}
              {records.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setQuickFilter('todos');
                    setEtapaFilter('TODAS');
                    setTipoFilter('TODOS');
                    setMateriaFilter('TODAS');
                    setRevisorFilter('TODOS');
                  }}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  Limpar filtros
                </button>
              )}
            </div>
          </div>
        ) : viewMode === 'planilha' ? (
          <>
            {/* FULL SPREADSHEET-STYLE DIVIDED GRID */}
            <div className="overflow-auto max-h-[68vh]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-20">
                  <tr className="bg-blue-950 text-white text-[11px] font-bold uppercase tracking-wide">
                    {canEdit && (
                      <th className="sticky left-0 z-30 bg-blue-950 py-2.5 px-3 border-r border-b border-blue-900 w-9 text-center">
                        <input
                          type="checkbox"
                          aria-label="Selecionar página inteira"
                          checked={allPageSelected}
                          onChange={toggleSelectAllPage}
                          className="rounded border-blue-300 text-blue-600 focus:ring-blue-400"
                        />
                      </th>
                    )}
                    <th className="py-2.5 px-3 border-r border-b border-blue-900 whitespace-nowrap">
                      Matéria
                    </th>
                    <th className="sticky left-0 md:left-9 z-30 bg-blue-950 py-2.5 px-3 border-r border-b border-blue-800 whitespace-nowrap min-w-[230px]">
                      Retranca
                    </th>
                    <th className="py-2.5 px-3 border-r border-b border-blue-900 whitespace-nowrap">
                      Projeto
                    </th>
                    <th className="py-2.5 px-2.5 border-r border-b border-blue-900 whitespace-nowrap text-center">
                      Ano/Série
                    </th>
                    <th className="py-2.5 px-2.5 border-r border-b border-blue-900 whitespace-nowrap text-center">
                      Unid.
                    </th>
                    <th className="py-2.5 px-2.5 border-r border-b border-blue-900 whitespace-nowrap text-center">
                      Cap.
                    </th>
                    <th className="py-2.5 px-2.5 border-r border-b border-blue-900 whitespace-nowrap text-center">
                      Livro
                    </th>
                    <th className="py-2.5 px-3 border-r border-b border-blue-900 whitespace-nowrap text-center">
                      Etapa
                    </th>
                    <th className="py-2.5 px-3 border-r border-b border-blue-900 whitespace-nowrap min-w-[145px]">
                      Revisor(a)
                    </th>
                    <th className="py-2.5 px-2.5 border-r border-b border-blue-900 whitespace-nowrap text-center">
                      Prestador
                    </th>
                    <th className="py-2.5 px-3 border-r border-b border-blue-900 whitespace-nowrap min-w-[175px]">
                      Status Material
                    </th>
                    <th className="py-2.5 px-2.5 border-r border-b border-blue-900 whitespace-nowrap text-right">
                      Qtd. Pgs
                    </th>
                    <th className="py-2.5 px-2.5 border-r border-b border-blue-900 whitespace-nowrap text-right">
                      Vlr / Pág
                    </th>
                    <th className="py-2.5 px-3 border-r border-b border-blue-900 whitespace-nowrap text-right">
                      Total
                    </th>
                    <th className="py-2.5 px-3 border-r border-b border-blue-900 whitespace-nowrap text-center">
                      Data Envio
                    </th>
                    <th className="py-2.5 px-3 border-r border-b border-blue-900 whitespace-nowrap text-center">
                      Estipulada
                    </th>
                    <th className="py-2.5 px-3 border-r border-b border-blue-900 whitespace-nowrap text-center">
                      Recebimento
                    </th>
                    <th className="py-2.5 px-3 border-r border-b border-blue-900 whitespace-nowrap text-center">
                      Lead Time
                    </th>
                    <th className="py-2.5 px-3 border-r border-b border-blue-900 whitespace-nowrap min-w-[140px]">
                      Status Pgto.
                    </th>
                    <th className="py-2.5 px-3 border-r border-b border-blue-900 whitespace-nowrap text-center">
                      Data Pgto.
                    </th>
                    <th className="py-2.5 px-3 border-r border-b border-blue-900 whitespace-nowrap min-w-[200px]">
                      Observações
                    </th>
                    {canEdit && (
                      <th className="py-2.5 px-3 border-b border-blue-900 whitespace-nowrap text-right">
                        Ações
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {paginated.map((rec, rowIdx) => {
                    const lead = computeLeadTime(rec);
                    const onTime = isDeliveredOnTime(rec);
                    const overdueDays =
                      !rec.dataRecebimento && refToday > rec.dataEntregaEstipulada
                        ? diffCalendarDays(rec.dataEntregaEstipulada, refToday)
                        : null;
                    const zebraBg = rowIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50';
                    const matSt = statusMaterialCellStyle(rec);

                    return (
                      <tr
                        key={rec.id}
                        className={`${zebraBg} hover:bg-blue-50/70 transition-colors border-b border-slate-200`}
                      >
                        {canEdit && (
                          <td
                            className={`sticky left-0 z-10 ${zebraBg} py-2 px-3 border-r border-slate-200 text-center`}
                          >
                            <input
                              type="checkbox"
                              aria-label={`Selecionar ${rec.retranca}`}
                              checked={selectedIds.has(rec.id)}
                              onChange={() => toggleSelectOne(rec.id)}
                              className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                            />
                          </td>
                        )}

                        <td className="py-2 px-3 border-r border-slate-200 font-medium text-slate-900 whitespace-nowrap">
                          {rec.materia}
                        </td>

                        <td
                          className={`sticky left-0 md:left-9 z-10 ${zebraBg} py-2 px-3 border-r-2 border-slate-300 font-mono-tabular font-semibold text-slate-950 whitespace-nowrap max-w-[260px] truncate`}
                          title={rec.retranca}
                        >
                          {rec.retranca}
                        </td>

                        <td className="py-2 px-3 border-r border-slate-200 text-slate-700 whitespace-nowrap">
                          {rec.projeto}
                        </td>

                        <td className="py-2 px-2.5 border-r border-slate-200 text-slate-800 whitespace-nowrap text-center">
                          {rec.anoSerie}
                        </td>

                        <td className="py-2 px-2.5 border-r border-slate-200 font-mono-tabular text-slate-800 whitespace-nowrap text-center">
                          {rec.unidade}
                        </td>

                        <td className="py-2 px-2.5 border-r border-slate-200 font-mono-tabular text-slate-800 whitespace-nowrap text-center">
                          {rec.capitulo}
                        </td>

                        <td
                          className={`py-2 px-2.5 border-r border-slate-200 whitespace-nowrap text-center ${livroCellStyle(rec.livro)}`}
                        >
                          {rec.livro}
                        </td>

                        <td className="py-2 px-3 border-r border-slate-200 font-semibold text-slate-900 whitespace-nowrap text-center">
                          {rec.etapa}
                        </td>

                        <td className="py-2 px-3 border-r border-slate-200 font-semibold text-slate-900 whitespace-nowrap">
                          {rec.revisor}
                        </td>

                        <td
                          className={`py-2 px-2.5 border-r border-slate-200 whitespace-nowrap text-center font-bold ${
                            rec.tipoPrestador === 'BUREAU'
                              ? 'bg-red-100/80 text-red-900'
                              : 'bg-amber-900/10 text-amber-950'
                          }`}
                        >
                          {rec.tipoPrestador}
                        </td>

                        <td
                          className={`py-2 px-3 border-r border-slate-200 whitespace-nowrap ${matSt.cellBg}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 font-semibold ${matSt.textColor}`}
                            >
                              {matSt.icon}
                              {matSt.label}
                            </span>
                            {canEdit &&
                              (rec.statusMaterial === 'Enviado' ||
                                rec.statusMaterial === 'Em Revisão' ||
                                rec.statusMaterial === 'Atrasado') && (
                                <button
                                  type="button"
                                  onClick={() => onOpenReceiveModal(rec)}
                                  className="px-2 py-0.5 text-[11px] font-semibold text-blue-800 bg-white hover:bg-blue-50 rounded border border-blue-300 transition-colors whitespace-nowrap shrink-0"
                                >
                                  Receber
                                </button>
                              )}
                            {canEdit && rec.statusMaterial === 'Recebido' && (
                              <button
                                type="button"
                                onClick={() => onQuickValidate(rec)}
                                className="px-2 py-0.5 text-[11px] font-semibold text-emerald-800 bg-white hover:bg-emerald-50 rounded border border-emerald-300 transition-colors whitespace-nowrap shrink-0"
                              >
                                Validar
                              </button>
                            )}
                          </div>
                        </td>

                        <td className="py-2 px-2.5 border-r border-slate-200 text-right font-mono-tabular text-slate-900 whitespace-nowrap">
                          {rec.quantidadePaginas}
                        </td>

                        <td className="py-2 px-2.5 border-r border-slate-200 text-right font-mono-tabular text-slate-700 whitespace-nowrap">
                          {formatBRL(rec.valorPorPagina)}
                        </td>

                        <td className="py-2 px-3 border-r border-slate-200 text-right font-mono-tabular font-bold text-slate-950 whitespace-nowrap">
                          {formatBRL(rec.valorTotal)}
                        </td>

                        <td className="py-2 px-3 border-r border-slate-200 text-center font-mono-tabular text-slate-800 whitespace-nowrap">
                          {formatDateBR(rec.dataEnvio)}
                        </td>

                        <td className="py-2 px-3 border-r border-slate-200 text-center font-mono-tabular text-slate-800 whitespace-nowrap">
                          {formatDateBR(rec.dataEntregaEstipulada)}
                        </td>

                        <td className="py-2 px-3 border-r border-slate-200 text-center font-mono-tabular text-slate-900 whitespace-nowrap">
                          {rec.dataRecebimento ? formatDateBR(rec.dataRecebimento) : '—'}
                        </td>

                        <td className="py-2 px-3 border-r border-slate-200 text-center font-mono-tabular whitespace-nowrap">
                          {lead.diasCorridos !== null ? (
                            <span
                              className={`font-semibold ${
                                onTime ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              {lead.diasCorridos}d · {onTime ? 'No prazo' : 'Atraso'}
                            </span>
                          ) : overdueDays && overdueDays > 0 ? (
                            <span className="font-semibold text-red-600">
                              +{overdueDays}d atraso
                            </span>
                          ) : (
                            <span className="text-slate-400">Em curso</span>
                          )}
                        </td>

                        <td
                          className={`py-2 px-3 border-r border-slate-200 whitespace-nowrap ${
                            rec.statusPagamento === 'Efetuado'
                              ? 'bg-emerald-50/90'
                              : rec.statusPagamento === 'Agendado'
                                ? 'bg-blue-50/90'
                                : 'bg-amber-50/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`font-semibold ${
                                rec.statusPagamento === 'Efetuado'
                                  ? 'text-emerald-800'
                                  : rec.statusPagamento === 'Agendado'
                                    ? 'text-blue-800'
                                    : 'text-amber-900'
                              }`}
                            >
                              {rec.statusPagamento}
                            </span>
                            {canEdit &&
                              rec.statusPagamento !== 'Efetuado' &&
                              rec.statusMaterial !== 'Cancelado' && (
                                <button
                                  type="button"
                                  onClick={() => onQuickPay(rec)}
                                  className="px-2 py-0.5 text-[11px] font-semibold text-slate-800 bg-white hover:bg-slate-100 rounded border border-slate-300 transition-colors whitespace-nowrap shrink-0"
                                >
                                  Pagar
                                </button>
                              )}
                          </div>
                        </td>

                        <td className="py-2 px-3 border-r border-slate-200 text-center font-mono-tabular text-slate-800 whitespace-nowrap">
                          {rec.dataPagamento ? formatDateBR(rec.dataPagamento) : '—'}
                        </td>

                        <td
                          className="py-2 px-3 border-r border-slate-200 text-slate-600 max-w-[240px] truncate"
                          title={rec.observacoes}
                        >
                          {rec.observacoes || '—'}
                        </td>

                        {canEdit && (
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEditRecord(rec)}
                                aria-label={`Editar ${rec.retranca}`}
                                className="p-1.5 rounded text-slate-600 hover:text-blue-700 hover:bg-blue-100/70 transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteRecord(rec)}
                                aria-label={`Excluir ${rec.retranca}`}
                                className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-100/70 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 bg-slate-50 text-xs text-slate-600">
              <span className="font-mono-tabular">
                Exibindo {(currentPage - 1) * PAGE_SIZE + 1}–
                {Math.min(currentPage * PAGE_SIZE, filtered.length)} de {formatNumberBR(filtered.length)}{' '}
                registros · Role horizontalmente para ver todas as colunas
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Anterior
                </button>
                <span className="font-mono-tabular px-2">
                  Página {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  Próxima
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        ) : (
          /* COMPACT SUMMARY MODE */
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-blue-950 text-white text-[11px] font-bold uppercase tracking-wide">
                    {canEdit && (
                      <th className="py-2.5 pl-4 pr-2 border-r border-blue-900 w-9">
                        <input
                          type="checkbox"
                          aria-label="Selecionar página inteira"
                          checked={allPageSelected}
                          onChange={toggleSelectAllPage}
                          className="rounded border-blue-300 text-blue-600"
                        />
                      </th>
                    )}
                    <th className="py-2.5 px-3 border-r border-blue-900">Material e Retranca</th>
                    <th className="py-2.5 px-3 border-r border-blue-900">Etapa</th>
                    <th className="py-2.5 px-3 border-r border-blue-900">Revisor(a)</th>
                    <th className="py-2.5 px-3 border-r border-blue-900 text-right">Págs / Total</th>
                    <th className="py-2.5 px-3 border-r border-blue-900">Envio e Prazo</th>
                    <th className="py-2.5 px-3 border-r border-blue-900">Status Material</th>
                    <th className="py-2.5 px-3 border-r border-blue-900">Pagamento</th>
                    {canEdit && <th className="py-2.5 pl-2 pr-4 text-right">Ações</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {paginated.map((rec, rowIdx) => {
                    const lead = computeLeadTime(rec);
                    const onTime = isDeliveredOnTime(rec);
                    const matSt = statusMaterialCellStyle(rec);
                    return (
                      <tr
                        key={rec.id}
                        className={`${
                          rowIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'
                        } hover:bg-blue-50/60 transition-colors`}
                      >
                        {canEdit && (
                          <td className="py-2.5 pl-4 pr-2 border-r border-slate-200">
                            <input
                              type="checkbox"
                              aria-label={`Selecionar ${rec.retranca}`}
                              checked={selectedIds.has(rec.id)}
                              onChange={() => toggleSelectOne(rec.id)}
                              className="rounded border-slate-300 text-blue-700"
                            />
                          </td>
                        )}
                        <td className="py-2.5 px-3 border-r border-slate-200 max-w-[280px]">
                          <div className="font-semibold text-slate-900 font-mono-tabular truncate">
                            {rec.retranca}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                            {rec.materia} · {rec.projeto} · {rec.anoSerie} · {rec.unidade} {rec.capitulo} · {rec.livro}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 font-semibold whitespace-nowrap">
                          {rec.etapa}
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 whitespace-nowrap">
                          <div className="font-semibold text-slate-900">{rec.revisor}</div>
                          <div
                            className={`text-[11px] font-bold ${
                              rec.tipoPrestador === 'BUREAU' ? 'text-red-700' : 'text-amber-900'
                            }`}
                          >
                            {rec.tipoPrestador}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 text-right font-mono-tabular whitespace-nowrap">
                          <div className="font-bold text-slate-900">{formatBRL(rec.valorTotal)}</div>
                          <div className="text-[11px] text-slate-500">
                            {rec.quantidadePaginas} pág · {formatBRL(rec.valorPorPagina)}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 font-mono-tabular whitespace-nowrap">
                          <div>
                            {formatDateBR(rec.dataEnvio)} → {formatDateBR(rec.dataEntregaEstipulada)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {rec.dataRecebimento
                              ? `Rec. ${formatDateBR(rec.dataRecebimento)} (${lead.diasCorridos}d · ${onTime ? 'no prazo' : 'atraso'})`
                              : 'Aguardando'}
                          </div>
                        </td>
                        <td className={`py-2.5 px-3 border-r border-slate-200 whitespace-nowrap ${matSt.cellBg}`}>
                          <div className="flex items-center gap-2">
                            <span className={`inline-flex items-center gap-1 font-semibold ${matSt.textColor}`}>
                              {matSt.icon}
                              {matSt.label}
                            </span>
                            {canEdit &&
                              (rec.statusMaterial === 'Enviado' ||
                                rec.statusMaterial === 'Em Revisão' ||
                                rec.statusMaterial === 'Atrasado') && (
                                <button
                                  type="button"
                                  onClick={() => onOpenReceiveModal(rec)}
                                  className="px-2 py-0.5 text-[11px] font-semibold text-blue-800 bg-white rounded border border-blue-300"
                                >
                                  Receber
                                </button>
                              )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-800">{rec.statusPagamento}</span>
                            {canEdit &&
                              rec.statusPagamento !== 'Efetuado' &&
                              rec.statusMaterial !== 'Cancelado' && (
                                <button
                                  type="button"
                                  onClick={() => onQuickPay(rec)}
                                  className="px-2 py-0.5 text-[11px] font-semibold text-slate-700 bg-slate-100 rounded border border-slate-300"
                                >
                                  Pagar
                                </button>
                              )}
                          </div>
                        </td>
                        {canEdit && (
                          <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onEditRecord(rec)}
                              className="p-1.5 rounded text-slate-500 hover:text-blue-700"
                              aria-label={`Editar ${rec.retranca}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteRecord(rec)}
                              className="p-1.5 rounded text-slate-400 hover:text-red-600"
                              aria-label={`Excluir ${rec.retranca}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 bg-slate-50 text-xs text-slate-600">
              <span className="font-mono-tabular">
                Exibindo {(currentPage - 1) * PAGE_SIZE + 1}–
                {Math.min(currentPage * PAGE_SIZE, filtered.length)} de {formatNumberBR(filtered.length)}{' '}
                registros
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Anterior
                </button>
                <span className="font-mono-tabular px-2">
                  Página {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  Próxima
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
