import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  ListChecks,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  DEFAULT_WORKSPACE_LISTS,
  EditableListKey,
  EditorialRecord,
  ProviderProfile,
  ProviderProfileInput,
  TipoPrestador,
} from '../types/editorial';
import { computeLeadTime, formatBRL, formatNumberBR, isDeliveredOnTime } from '../lib/editorialUtils';

interface ProvidersViewProps {
  providers: ProviderProfile[];
  records: EditorialRecord[];
  lists: Omit<typeof DEFAULT_WORKSPACE_LISTS, never>;
  canEdit: boolean;
  onSaveProvider: (input: ProviderProfileInput, existingId?: string) => Promise<void>;
  onDeleteProvider: (providerId: string) => Promise<void>;
  onSaveLists: (nextLists: typeof DEFAULT_WORKSPACE_LISTS) => Promise<void>;
}

const LIST_SECTIONS: Array<{
  key: EditableListKey;
  title: string;
  placeholder: string;
  maxLen: number;
}> = [
  { key: 'projetos', title: 'Projetos', placeholder: 'Ex.: PNLD EM 2027', maxLen: BLUEPRINT_LIMITS.projetoMax },
  { key: 'materias', title: 'Matérias', placeholder: 'Ex.: Filosofia', maxLen: BLUEPRINT_LIMITS.materiaMax },
  { key: 'anosSeries', title: 'Anos / Séries', placeholder: 'Ex.: 1º Ano EM', maxLen: BLUEPRINT_LIMITS.anoSerieMax },
  { key: 'unidades', title: 'Unidades', placeholder: 'Ex.: U9', maxLen: BLUEPRINT_LIMITS.unidadeMax },
  { key: 'capitulos', title: 'Capítulos', placeholder: 'Ex.: C13', maxLen: BLUEPRINT_LIMITS.capituloMax },
  { key: 'livros', title: 'Livros', placeholder: 'Ex.: LA', maxLen: BLUEPRINT_LIMITS.livroMax },
];

export const ProvidersView: React.FC<ProvidersViewProps> = ({
  providers,
  records,
  lists,
  canEdit,
  onSaveProvider,
  onDeleteProvider,
  onSaveLists,
}) => {
  const [nome, setNome] = useState('');
  const [tipo, setTipo] = useState<TipoPrestador>('REVISOR');
  const [valorPadrao, setValorPadrao] = useState('8.00');
  const [especialidade, setEspecialidade] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [filterTipo, setFilterTipo] = useState<TipoPrestador | 'TODOS'>('TODOS');
  const [newListValues, setNewListValues] = useState<Record<EditableListKey, string>>({
    projetos: '',
    materias: '',
    anosSeries: '',
    unidades: '',
    capitulos: '',
    livros: '',
  });
  const [savingListKey, setSavingListKey] = useState<EditableListKey | null>(null);

  const aggregated = useMemo(() => {
    const map = new Map<
      string,
      {
        nome: string;
        tipoPrestador: TipoPrestador;
        materiais: number;
        paginas: number;
        valorTotal: number;
        leadSum: number;
        leadCount: number;
        onTimeCount: number;
        evalCount: number;
        registered?: ProviderProfile;
      }
    >();

    for (const p of providers) {
      const key = p.nome.trim().toUpperCase();
      map.set(key, {
        nome: p.nome,
        tipoPrestador: p.tipoPrestador,
        materiais: 0,
        paginas: 0,
        valorTotal: 0,
        leadSum: 0,
        leadCount: 0,
        onTimeCount: 0,
        evalCount: 0,
        registered: p,
      });
    }

    for (const r of records) {
      if (r.statusMaterial === 'Cancelado') continue;
      const key = r.revisor.trim().toUpperCase();
      if (!key) continue;
      const existing = map.get(key) ?? {
        nome: r.revisor,
        tipoPrestador: r.tipoPrestador,
        materiais: 0,
        paginas: 0,
        valorTotal: 0,
        leadSum: 0,
        leadCount: 0,
        onTimeCount: 0,
        evalCount: 0,
      };
      existing.materiais += 1;
      existing.paginas += r.quantidadePaginas;
      existing.valorTotal += r.valorTotal;
      const lt = computeLeadTime(r);
      if (lt.diasCorridos !== null) {
        existing.leadSum += lt.diasCorridos;
        existing.leadCount += 1;
      }
      const onTime = isDeliveredOnTime(r);
      if (onTime !== null) {
        existing.evalCount += 1;
        if (onTime) existing.onTimeCount += 1;
      }
      map.set(key, existing);
    }

    return Array.from(map.values())
      .filter((item) => filterTipo === 'TODOS' || item.tipoPrestador === filterTipo)
      .sort((a, b) => b.paginas - a.paginas || a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [providers, records, filterTipo]);

  const handleSubmitProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return;
    setSaving(true);
    try {
      await onSaveProvider(
        {
          nome: nome.trim().slice(0, BLUEPRINT_LIMITS.revisorMax),
          tipoPrestador: tipo,
          valorPadraoPagina: Math.max(0, Number(valorPadrao) || 0),
          especialidade: especialidade.trim().slice(0, BLUEPRINT_LIMITS.especialidadeMax),
          ativo: true,
        },
        editingId ?? undefined,
      );
      setNome('');
      setEspecialidade('');
      setValorPadrao('8.00');
      setEditingId(null);
    } finally {
      setSaving(false);
    }
  };

  const startEditProvider = (p: ProviderProfile) => {
    setEditingId(p.id);
    setNome(p.nome);
    setTipo(p.tipoPrestador);
    setValorPadrao(String(p.valorPadraoPagina));
    setEspecialidade(p.especialidade || '');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setNome('');
    setEspecialidade('');
    setValorPadrao('8.00');
  };

  const handleAddListItem = async (key: EditableListKey, maxLen: number) => {
    const val = newListValues[key].trim().slice(0, maxLen);
    if (!val) return;
    const current = lists[key] || [];
    if (current.some((item) => item.toLowerCase() === val.toLowerCase())) {
      setNewListValues((prev) => ({ ...prev, [key]: '' }));
      return;
    }
    if (current.length >= 100) return;

    setSavingListKey(key);
    try {
      await onSaveLists({
        ...lists,
        [key]: [...current, val],
      });
      setNewListValues((prev) => ({ ...prev, [key]: '' }));
    } finally {
      setSavingListKey(null);
    }
  };

  const handleRemoveListItem = async (key: EditableListKey, itemToRemove: string) => {
    const current = lists[key] || [];
    if (current.length <= 1) return; // keep at least 1 option per rule invariant
    setSavingListKey(key);
    try {
      await onSaveLists({
        ...lists,
        [key]: current.filter((i) => i !== itemToRemove),
      });
    } finally {
      setSavingListKey(null);
    }
  };

  const handleRestoreDefaults = async () => {
    setSavingListKey('materias');
    try {
      await onSaveLists({ ...DEFAULT_WORKSPACE_LISTS });
    } finally {
      setSavingListKey(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Section 1: Revisores e Bureaus */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Revisores, Bureaus e Listas Suspensas
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Adicione ou edite revisores e bureaus aqui para atualizar automaticamente a lista suspensa de envios e a tarifa padrão por página.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            {(
              [
                ['TODOS', 'Todos'],
                ['BUREAU', 'Bureaus'],
                ['REVISOR', 'Revisores'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilterTipo(k)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filterTipo === k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {canEdit && (
          <form
            onSubmit={handleSubmitProvider}
            className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
          >
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {editingId ? 'Editando prestador' : 'Novo revisor(a) ou bureau'}
              </label>
              <input
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.revisorMax}
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: GERCYANE ou BUREAU ALFA"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tipo</label>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value as TipoPrestador)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="REVISOR">REVISOR</option>
                <option value="BUREAU">BUREAU</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tarifa (R$/pág.)</label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={valorPadrao}
                onChange={(e) => setValorPadrao(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Especialidade</label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.especialidadeMax}
                value={especialidade}
                onChange={(e) => setEspecialidade(e.target.value)}
                placeholder="Ex.: Humanas / Matemática"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {editingId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                {saving ? 'Salvando...' : editingId ? 'Salvar' : 'Adicionar'}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="p-2 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg"
                  aria-label="Cancelar edição"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </form>
        )}

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {aggregated.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Nenhum prestador cadastrado ou registrado nos envios ainda.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-blue-950 text-white text-[11px] font-semibold uppercase tracking-wider">
                    <th className="py-3 px-4 border-r border-blue-900">Prestador</th>
                    <th className="py-3 px-4 border-r border-blue-900">Tipo</th>
                    <th className="py-3 px-4 border-r border-blue-900">Tarifa e Especialidade</th>
                    <th className="py-3 px-4 border-r border-blue-900 text-right">Materiais</th>
                    <th className="py-3 px-4 border-r border-blue-900 text-right">Páginas</th>
                    <th className="py-3 px-4 border-r border-blue-900 text-right">Valor total</th>
                    <th className="py-3 px-4 border-r border-blue-900 text-right">Lead time</th>
                    <th className="py-3 px-4 border-r border-blue-900 text-right">No prazo</th>
                    {canEdit && <th className="py-3 px-4 text-right">Ações</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {aggregated.map((item, idx) => {
                    const avgLead = item.leadCount > 0 ? item.leadSum / item.leadCount : null;
                    const onTimePct = item.evalCount > 0 ? (item.onTimeCount / item.evalCount) * 100 : null;
                    return (
                      <tr
                        key={item.nome}
                        className={`${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'} hover:bg-blue-50/50`}
                      >
                        <td className="py-2.5 px-4 border-r border-slate-200 font-semibold text-slate-900">
                          <span className="inline-flex items-center gap-2">
                            {item.tipoPrestador === 'BUREAU' ? (
                              <Building2 className="w-4 h-4 text-red-600 shrink-0" />
                            ) : (
                              <Users className="w-4 h-4 text-blue-700 shrink-0" />
                            )}
                            {item.nome}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 border-r border-slate-200 text-xs font-bold">
                          <span
                            className={
                              item.tipoPrestador === 'BUREAU' ? 'text-red-700' : 'text-amber-900'
                            }
                          >
                            {item.tipoPrestador}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 border-r border-slate-200 text-xs text-slate-600">
                          {item.registered ? (
                            <span className="inline-flex items-center gap-1.5 font-mono-tabular">
                              <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                              {formatBRL(item.registered.valorPadraoPagina)}/pág
                              {item.registered.especialidade ? ` · ${item.registered.especialidade}` : ''}
                            </span>
                          ) : (
                            <span className="text-slate-400">Importado dos envios (cadastre para fixar tarifa)</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 border-r border-slate-200 text-right font-mono-tabular">
                          {formatNumberBR(item.materiais)}
                        </td>
                        <td className="py-2.5 px-4 border-r border-slate-200 text-right font-mono-tabular font-semibold">
                          {formatNumberBR(item.paginas)}
                        </td>
                        <td className="py-2.5 px-4 border-r border-slate-200 text-right font-mono-tabular">
                          {formatBRL(item.valorTotal)}
                        </td>
                        <td className="py-2.5 px-4 border-r border-slate-200 text-right font-mono-tabular text-slate-600">
                          {avgLead !== null ? `${formatNumberBR(avgLead, 1)}d` : '—'}
                        </td>
                        <td className="py-2.5 px-4 border-r border-slate-200 text-right font-mono-tabular font-semibold">
                          {onTimePct !== null ? `${formatNumberBR(onTimePct, 1)}%` : '—'}
                        </td>
                        {canEdit && (
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            {item.registered ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => startEditProvider(item.registered!)}
                                  className="p-1.5 rounded text-slate-500 hover:text-blue-700 hover:bg-blue-50"
                                  aria-label={`Editar ${item.nome}`}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteProvider(item.registered!.id)}
                                  className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50"
                                  aria-label={`Remover ${item.nome}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(null);
                                  setNome(item.nome);
                                  setTipo(item.tipoPrestador);
                                  setValorPadrao(
                                    item.paginas > 0 ? (item.valorTotal / item.paginas).toFixed(2) : '8.00',
                                  );
                                }}
                                className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
                              >
                                Fixar na lista
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Section 2: Listas Suspensas do Formulário */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <ListChecks className="w-5 h-5 text-blue-700" />
              Configuração das listas suspensas
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Personalize os itens disponíveis nos seletores de Projeto, Matéria, Ano/Série, Unidade, Capítulo e Livro.
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={handleRestoreDefaults}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restaurar padrão
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {LIST_SECTIONS.map((sec) => {
            const items = lists[sec.key] || [];
            return (
              <div
                key={sec.key}
                className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-bold text-slate-900">{sec.title}</h3>
                    <span className="text-xs font-mono-tabular text-slate-500">
                      {items.length} opções
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-48 overflow-y-auto">
                    {items.map((opt) => (
                      <div
                        key={opt}
                        className="flex items-center justify-between px-3 py-1.5 text-xs text-slate-800 hover:bg-slate-50"
                      >
                        <span className="truncate pr-2 font-medium">{opt}</span>
                        {canEdit && items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveListItem(sec.key, opt)}
                            disabled={savingListKey === sec.key}
                            aria-label={`Remover ${opt} de ${sec.title}`}
                            className="text-slate-400 hover:text-red-600 p-0.5 shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {canEdit && (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      maxLength={sec.maxLen}
                      value={newListValues[sec.key]}
                      onChange={(e) =>
                        setNewListValues((prev) => ({ ...prev, [sec.key]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddListItem(sec.key, sec.maxLen);
                        }
                      }}
                      placeholder={sec.placeholder}
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                    <button
                      type="button"
                      disabled={savingListKey === sec.key || !newListValues[sec.key].trim()}
                      onClick={() => handleAddListItem(sec.key, sec.maxLen)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Incluir
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
