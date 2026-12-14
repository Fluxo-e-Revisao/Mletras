import React, { useEffect, useMemo, useState } from 'react';
import { Plus, RefreshCw, Settings2, X } from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  DEFAULT_WORKSPACE_LISTS,
  EditableListKey,
  EditorialRecord,
  EditorialRecordInput,
  ETAPAS,
  ProviderProfile,
  ProviderProfileInput,
  STATUS_MATERIAIS,
  STATUS_PAGAMENTOS,
  TipoPrestador,
} from '../types/editorial';
import {
  addDaysISO,
  buildRetranca,
  computeLeadTime,
  formatBRL,
  sanitizeRecordInput,
  todayISO,
} from '../lib/editorialUtils';

interface RecordModalProps {
  open: boolean;
  initialRecord: EditorialRecord | null;
  defaultProject: string;
  providers: ProviderProfile[];
  knownReviewers: Array<{ nome: string; tipoPrestador: TipoPrestador; valorPorPagina: number }>;
  lists: typeof DEFAULT_WORKSPACE_LISTS;
  onClose: () => void;
  onSave: (data: EditorialRecordInput, keepOpen: boolean) => Promise<void>;
  onQuickCreateProvider: (input: ProviderProfileInput) => Promise<void>;
  onQuickAddListOption: (key: EditableListKey, value: string) => Promise<void>;
  onOpenListsManager: () => void;
}

function createEmptyForm(
  defaultProject: string,
  lists: typeof DEFAULT_WORKSPACE_LISTS,
): EditorialRecordInput {
  const hoje = todayISO();
  const base = {
    materia: lists.materias[0] || 'Geografia',
    livro: lists.livros[0] || 'LE',
    anoSerie: lists.anosSeries.find((a) => a.includes('6º')) || lists.anosSeries[0] || '6º Ano',
    unidade: lists.unidades[0] || 'U1',
    capitulo: lists.capitulos[0] || 'C1',
  };
  return {
    ...base,
    retranca: buildRetranca(base),
    projeto: defaultProject || lists.projetos[0] || 'PNLD EFAF',
    etapa: 'P0',
    revisor: '',
    tipoPrestador: 'REVISOR',
    statusMaterial: 'Enviado',
    quantidadePaginas: 16,
    valorPorPagina: 8,
    valorTotal: 128,
    dataEnvio: hoje,
    dataEntregaEstipulada: addDaysISO(hoje, 6),
    dataRecebimento: '',
    statusPagamento: 'Pendente',
    dataPagamento: '',
    observacoes: '',
  };
}

function ensureOption(options: string[], currentValue: string): string[] {
  if (!currentValue || options.includes(currentValue)) return options;
  return [currentValue, ...options];
}

export const RecordModal: React.FC<RecordModalProps> = ({
  open,
  initialRecord,
  defaultProject,
  providers,
  knownReviewers,
  lists,
  onClose,
  onSave,
  onQuickCreateProvider,
  onQuickAddListOption,
  onOpenListsManager,
}) => {
  const [form, setForm] = useState<EditorialRecordInput>(() =>
    createEmptyForm(defaultProject, lists),
  );
  const [retrancaManual, setRetrancaManual] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Quick-add reviewer inline state
  const [addingReviewer, setAddingReviewer] = useState(false);
  const [newRevName, setNewRevName] = useState('');
  const [newRevType, setNewRevType] = useState<TipoPrestador>('REVISOR');
  const [newRevRate, setNewRevRate] = useState('8.00');
  const [savingNewRev, setSavingNewRev] = useState(false);

  // Quick-add list option inline state
  const [addingListKey, setAddingListKey] = useState<EditableListKey | null>(null);
  const [newListOpt, setNewListOpt] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setAddingReviewer(false);
    setAddingListKey(null);
    if (initialRecord) {
      setForm({
        materia: initialRecord.materia,
        retranca: initialRecord.retranca,
        projeto: initialRecord.projeto,
        anoSerie: initialRecord.anoSerie,
        unidade: initialRecord.unidade,
        capitulo: initialRecord.capitulo,
        livro: initialRecord.livro,
        etapa: initialRecord.etapa,
        revisor: initialRecord.revisor,
        tipoPrestador: initialRecord.tipoPrestador,
        statusMaterial: initialRecord.statusMaterial,
        quantidadePaginas: initialRecord.quantidadePaginas,
        valorPorPagina: initialRecord.valorPorPagina,
        valorTotal: initialRecord.valorTotal,
        dataEnvio: initialRecord.dataEnvio,
        dataEntregaEstipulada: initialRecord.dataEntregaEstipulada,
        dataRecebimento: initialRecord.dataRecebimento,
        statusPagamento: initialRecord.statusPagamento,
        dataPagamento: initialRecord.dataPagamento,
        observacoes: initialRecord.observacoes,
      });
      setRetrancaManual(true);
    } else {
      setForm(createEmptyForm(defaultProject, lists));
      setRetrancaManual(false);
    }
  }, [open, initialRecord, defaultProject, lists]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const providerSuggestions = useMemo(() => {
    const map = new Map<string, { nome: string; tipoPrestador: TipoPrestador; valorPorPagina: number }>();
    for (const k of knownReviewers) {
      map.set(k.nome.trim().toUpperCase(), k);
    }
    for (const p of providers) {
      if (p.ativo) {
        map.set(p.nome.trim().toUpperCase(), {
          nome: p.nome,
          tipoPrestador: p.tipoPrestador,
          valorPorPagina: p.valorPadraoPagina,
        });
      }
    }
    if (form.revisor && !map.has(form.revisor.trim().toUpperCase())) {
      map.set(form.revisor.trim().toUpperCase(), {
        nome: form.revisor,
        tipoPrestador: form.tipoPrestador,
        valorPorPagina: form.valorPorPagina,
      });
    }
    return Array.from(map.values()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [providers, knownReviewers, form.revisor, form.tipoPrestador, form.valorPorPagina]);

  if (!open) return null;

  const updateField = <K extends keyof EditorialRecordInput>(key: K, value: EditorialRecordInput[K]) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (!retrancaManual && ['materia', 'livro', 'anoSerie', 'unidade', 'capitulo'].includes(key)) {
        next.retranca = buildRetranca({
          materia: next.materia,
          livro: next.livro,
          anoSerie: next.anoSerie,
          unidade: next.unidade,
          capitulo: next.capitulo,
        });
      }
      if (key === 'quantidadePaginas' || key === 'valorPorPagina') {
        const pgs = Number(key === 'quantidadePaginas' ? value : next.quantidadePaginas) || 0;
        const val = Number(key === 'valorPorPagina' ? value : next.valorPorPagina) || 0;
        next.valorTotal = Math.round(pgs * val * 100) / 100;
      }
      return next;
    });
  };

  const handleSelectRevisor = (rawName: string) => {
    const match = providerSuggestions.find((p) => p.nome === rawName);
    setForm((prev) => {
      const next = { ...prev, revisor: rawName };
      if (match) {
        next.tipoPrestador = match.tipoPrestador;
        next.valorPorPagina = match.valorPorPagina;
        next.valorTotal =
          Math.round((Number(prev.quantidadePaginas) || 0) * match.valorPorPagina * 100) / 100;
      }
      return next;
    });
  };

  const handleCreateInlineReviewer = async () => {
    const cleanName = newRevName.trim().slice(0, BLUEPRINT_LIMITS.revisorMax);
    if (!cleanName) return;
    const rate = Math.max(0, Number(newRevRate) || 0);
    setSavingNewRev(true);
    try {
      await onQuickCreateProvider({
        nome: cleanName,
        tipoPrestador: newRevType,
        valorPadraoPagina: rate,
        especialidade: '',
        ativo: true,
      });
      setForm((prev) => ({
        ...prev,
        revisor: cleanName,
        tipoPrestador: newRevType,
        valorPorPagina: rate,
        valorTotal: Math.round((Number(prev.quantidadePaginas) || 0) * rate * 100) / 100,
      }));
      setNewRevName('');
      setAddingReviewer(false);
    } finally {
      setSavingNewRev(false);
    }
  };

  const handleSaveInlineListOpt = async (key: EditableListKey, fieldKey: keyof EditorialRecordInput) => {
    const val = newListOpt.trim();
    if (!val) return;
    await onQuickAddListOption(key, val);
    updateField(fieldKey, val as never);
    setNewListOpt('');
    setAddingListKey(null);
  };

  const lead = computeLeadTime(form);

  const handleSubmit = async (keepOpen: boolean) => {
    if (!form.materia.trim() || !form.retranca.trim() || !form.revisor.trim()) {
      setError('Selecione Matéria, Retranca e Revisor(a) antes de salvar.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const clean = sanitizeRecordInput(form);
      await onSave(clean, keepOpen);
      if (keepOpen) {
        const capIdx = lists.capitulos.indexOf(form.capitulo);
        const nextCap =
          capIdx >= 0 && capIdx + 1 < lists.capitulos.length
            ? lists.capitulos[capIdx + 1]
            : form.capitulo;
        setForm((prev) => {
          const next = {
            ...prev,
            capitulo: nextCap,
            statusMaterial: 'Enviado' as const,
            dataRecebimento: '',
            statusPagamento: 'Pendente' as const,
            dataPagamento: '',
            observacoes: '',
          };
          next.retranca = buildRetranca({
            materia: next.materia,
            livro: next.livro,
            anoSerie: next.anoSerie,
            unidade: next.unidade,
            capitulo: next.capitulo,
          });
          return next;
        });
        setRetrancaManual(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar registro.');
    } finally {
      setSaving(false);
    }
  };

  const renderSelectWithQuickAdd = (params: {
    label: string;
    listKey: EditableListKey;
    fieldKey: 'projeto' | 'materia' | 'anoSerie' | 'unidade' | 'capitulo' | 'livro';
    options: string[];
    value: string;
  }) => {
    const isAdding = addingListKey === params.listKey;
    const opts = ensureOption(params.options, params.value);
    return (
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="block text-xs font-medium text-slate-700">{params.label}</label>
          <button
            type="button"
            onClick={() => {
              setAddingListKey(isAdding ? null : params.listKey);
              setNewListOpt('');
            }}
            title={`Adicionar opção em ${params.label}`}
            className="inline-flex items-center gap-0.5 text-[11px] font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
          >
            <Plus className="w-3 h-3" />
            Adicionar
          </button>
        </div>
        {isAdding ? (
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              autoFocus
              value={newListOpt}
              onChange={(e) => setNewListOpt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSaveInlineListOpt(params.listKey, params.fieldKey);
                }
              }}
              placeholder={`Novo item em ${params.label}`}
              className="flex-1 min-w-0 px-2.5 py-2 text-xs border border-blue-500 rounded-lg focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleSaveInlineListOpt(params.listKey, params.fieldKey)}
              className="px-2.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              OK
            </button>
            <button
              type="button"
              onClick={() => setAddingListKey(null)}
              className="p-2 text-slate-500 hover:text-slate-800"
              aria-label="Cancelar"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <select
            value={params.value}
            onChange={(e) => updateField(params.fieldKey, e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          >
            {opts.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        )}
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div>
            <h2 id="record-modal-title" className="text-lg font-bold text-slate-900">
              {initialRecord ? 'Editar lançamento editorial' : 'Novo envio para revisão'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Todas as listas suspensas podem ser ampliadas diretamente aqui ou na aba Listas e Revisores.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenListsManager();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Settings2 className="w-3.5 h-3.5" />
              Gerenciar listas
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar janela"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          {/* Bloco 1: Identificação Editorial */}
          <section>
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              01. Identificação do material
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {renderSelectWithQuickAdd({
                label: 'Projeto',
                listKey: 'projetos',
                fieldKey: 'projeto',
                options: lists.projetos,
                value: form.projeto,
              })}

              {renderSelectWithQuickAdd({
                label: 'Matéria',
                listKey: 'materias',
                fieldKey: 'materia',
                options: lists.materias,
                value: form.materia,
              })}

              {renderSelectWithQuickAdd({
                label: 'Ano / Série',
                listKey: 'anosSeries',
                fieldKey: 'anoSerie',
                options: lists.anosSeries,
                value: form.anoSerie,
              })}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Etapa</label>
                <select
                  value={form.etapa}
                  onChange={(e) =>
                    updateField('etapa', e.target.value as EditorialRecordInput['etapa'])
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                >
                  {ETAPAS.map((et) => (
                    <option key={et} value={et}>
                      {et}
                    </option>
                  ))}
                </select>
              </div>

              {renderSelectWithQuickAdd({
                label: 'Unidade',
                listKey: 'unidades',
                fieldKey: 'unidade',
                options: lists.unidades,
                value: form.unidade,
              })}

              {renderSelectWithQuickAdd({
                label: 'Capítulo',
                listKey: 'capitulos',
                fieldKey: 'capitulo',
                options: lists.capitulos,
                value: form.capitulo,
              })}

              {renderSelectWithQuickAdd({
                label: 'Livro',
                listKey: 'livros',
                fieldKey: 'livro',
                options: lists.livros,
                value: form.livro,
              })}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-slate-700">Retranca</label>
                  <button
                    type="button"
                    onClick={() => {
                      setRetrancaManual(false);
                      setForm((prev) => ({
                        ...prev,
                        retranca: buildRetranca({
                          materia: prev.materia,
                          livro: prev.livro,
                          anoSerie: prev.anoSerie,
                          unidade: prev.unidade,
                          capitulo: prev.capitulo,
                        }),
                      }));
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-blue-700 hover:underline whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Regerar
                  </button>
                </div>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.retrancaMax}
                  value={form.retranca}
                  onChange={(e) => {
                    setRetrancaManual(true);
                    updateField('retranca', e.target.value);
                  }}
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>
          </section>

          <hr className="border-slate-200" />

          {/* Bloco 2: Prestador e Valores */}
          <section>
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              02. Prestador e valores
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="lg:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Revisor(a) / Bureau
                  </label>
                  <button
                    type="button"
                    onClick={() => setAddingReviewer((v) => !v)}
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3 h-3" />
                    {addingReviewer ? 'Voltar para lista' : 'Novo revisor'}
                  </button>
                </div>

                {addingReviewer ? (
                  <div className="p-2.5 rounded-lg border border-blue-200 bg-blue-50/40 space-y-2">
                    <input
                      type="text"
                      autoFocus
                      maxLength={BLUEPRINT_LIMITS.revisorMax}
                      value={newRevName}
                      onChange={(e) => setNewRevName(e.target.value)}
                      placeholder="Nome do revisor(a) ou bureau"
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                    <div className="flex items-center gap-2">
                      <select
                        value={newRevType}
                        onChange={(e) => setNewRevType(e.target.value as TipoPrestador)}
                        className="px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="REVISOR">REVISOR</option>
                        <option value="BUREAU">BUREAU</option>
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={newRevRate}
                        onChange={(e) => setNewRevRate(e.target.value)}
                        placeholder="R$/pág"
                        className="w-24 px-2 py-1.5 text-xs font-mono-tabular border border-slate-300 rounded-lg bg-white"
                      />
                      <button
                        type="button"
                        disabled={savingNewRev || !newRevName.trim()}
                        onClick={handleCreateInlineReviewer}
                        className="flex-1 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap shrink-0"
                      >
                        {savingNewRev ? '...' : 'Salvar na lista'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <select
                    value={form.revisor}
                    onChange={(e) => handleSelectRevisor(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  >
                    <option value="">Selecione um revisor ou bureau...</option>
                    {providerSuggestions.map((p) => (
                      <option key={p.nome} value={p.nome}>
                        {p.nome} ({p.tipoPrestador} · {formatBRL(p.valorPorPagina)}/pág)
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tipo de prestador
                </label>
                <select
                  value={form.tipoPrestador}
                  onChange={(e) =>
                    updateField('tipoPrestador', e.target.value as 'REVISOR' | 'BUREAU')
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                >
                  <option value="REVISOR">REVISOR</option>
                  <option value="BUREAU">BUREAU</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Qtd. páginas</label>
                <input
                  type="number"
                  min={1}
                  max={BLUEPRINT_LIMITS.maxPaginas}
                  value={form.quantidadePaginas}
                  onChange={(e) => updateField('quantidadePaginas', Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Valor / pág. (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={BLUEPRINT_LIMITS.maxValorPorPagina}
                  value={form.valorPorPagina}
                  onChange={(e) => updateField('valorPorPagina', Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-4 px-4 py-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <span className="text-slate-600">
                Valor total calculado:{' '}
                <strong className="text-sm text-slate-900 font-mono-tabular">
                  {formatBRL(form.valorTotal)}
                </strong>
              </span>
              {lead.diasCorridos !== null ? (
                <span className="text-slate-600 font-mono-tabular">
                  Lead time:{' '}
                  <strong className="text-slate-900">{lead.diasCorridos} dias corridos</strong> (
                  {lead.diasUteis} dias úteis)
                </span>
              ) : (
                <span className="text-slate-500">
                  Lead time calculado ao informar a data de recebimento
                </span>
              )}
            </div>
          </section>

          <hr className="border-slate-200" />

          {/* Bloco 3: Prazos, Status e Pagamento */}
          <section>
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              03. Prazos, status e pagamento
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Data de envio
                </label>
                <input
                  type="date"
                  value={form.dataEnvio}
                  onChange={(e) => updateField('dataEnvio', e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Entrega estipulada
                </label>
                <input
                  type="date"
                  value={form.dataEntregaEstipulada}
                  onChange={(e) => updateField('dataEntregaEstipulada', e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Data de recebimento
                </label>
                <input
                  type="date"
                  value={form.dataRecebimento}
                  onChange={(e) => updateField('dataRecebimento', e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Status do material
                </label>
                <select
                  value={form.statusMaterial}
                  onChange={(e) =>
                    updateField(
                      'statusMaterial',
                      e.target.value as EditorialRecordInput['statusMaterial'],
                    )
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                >
                  {STATUS_MATERIAIS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Status de pagamento
                </label>
                <select
                  value={form.statusPagamento}
                  onChange={(e) =>
                    updateField(
                      'statusPagamento',
                      e.target.value as EditorialRecordInput['statusPagamento'],
                    )
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                >
                  {STATUS_PAGAMENTOS.map((sp) => (
                    <option key={sp} value={sp}>
                      {sp}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Data do pagamento
                </label>
                <input
                  type="date"
                  value={form.dataPagamento}
                  onChange={(e) => updateField('dataPagamento', e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-medium text-slate-700 mb-1">Observações</label>
                <textarea
                  rows={2}
                  maxLength={BLUEPRINT_LIMITS.observacoesMax}
                  value={form.observacoes}
                  onChange={(e) => updateField('observacoes', e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  placeholder="Anotações sobre ajustes, inconsistências, prazos ou faturamento..."
                />
              </div>
            </div>
          </section>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 px-6 py-4 border-t border-slate-200 bg-slate-50/70">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Cancelar
          </button>
          {!initialRecord && (
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSubmit(true)}
              className="px-4 py-2 text-sm font-medium text-blue-800 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Salvar e adicionar próximo
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSubmit(false)}
            className="px-5 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {saving ? 'Salvando...' : initialRecord ? 'Salvar alterações' : 'Salvar envio'}
          </button>
        </div>
      </div>
    </div>
  );
};
