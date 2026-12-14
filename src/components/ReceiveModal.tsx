import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, X } from 'lucide-react';
import { BLUEPRINT_LIMITS, EditorialRecord, StatusMaterial } from '../types/editorial';
import { computeLeadTime, formatDateBR, isDeliveredOnTime, todayISO } from '../lib/editorialUtils';

interface ReceiveModalProps {
  record: EditorialRecord | null;
  onClose: () => void;
  onConfirm: (
    record: EditorialRecord,
    payload: { dataRecebimento: string; statusMaterial: StatusMaterial; observacoes: string },
  ) => Promise<void>;
}

export const ReceiveModal: React.FC<ReceiveModalProps> = ({ record, onClose, onConfirm }) => {
  const [dataRecebimento, setDataRecebimento] = useState(todayISO());
  const [statusMaterial, setStatusMaterial] = useState<StatusMaterial>('Validado');
  const [observacoes, setObservacoes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!record) return;
    setDataRecebimento(record.dataRecebimento || todayISO());
    setStatusMaterial(record.statusMaterial === 'Recebido' ? 'Validado' : 'Validado');
    setObservacoes(record.observacoes || '');
  }, [record]);

  if (!record) return null;

  const lead = computeLeadTime({ dataEnvio: record.dataEnvio, dataRecebimento });
  const onTime = isDeliveredOnTime({
    dataEntregaEstipulada: record.dataEntregaEstipulada,
    dataRecebimento,
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onConfirm(record, {
        dataRecebimento,
        statusMaterial,
        observacoes: observacoes.trim().slice(0, BLUEPRINT_LIMITS.observacoesMax),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSave}
        className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50/70">
          <div>
            <h2 className="text-base font-bold text-slate-900">Registrar recebimento</h2>
            <p className="text-xs font-mono-tabular text-slate-500 mt-0.5 truncate max-w-[320px]">
              {record.retranca}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-1">
            <span>Revisor: <strong className="text-slate-900">{record.revisor}</strong></span>
            <span>·</span>
            <span>Envio: <strong className="font-mono-tabular text-slate-900">{formatDateBR(record.dataEnvio)}</strong></span>
            <span>·</span>
            <span>Prazo: <strong className="font-mono-tabular text-slate-900">{formatDateBR(record.dataEntregaEstipulada)}</strong></span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Data de recebimento
            </label>
            <input
              type="date"
              required
              value={dataRecebimento}
              onChange={(e) => setDataRecebimento(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Novo status do material
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['Recebido', 'Validado'] as StatusMaterial[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusMaterial(st)}
                  className={`px-3 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    statusMaterial === st
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-700 font-mono-tabular">
              <Clock className="w-3.5 h-3.5 text-slate-500" />
              Lead time: <strong>{lead.diasCorridos ?? 0}d corridos</strong> ({lead.diasUteis ?? 0}d úteis)
            </span>
            {onTime !== null && (
              <span
                className={`inline-flex items-center gap-1 font-medium ${
                  onTime ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {onTime ? 'No prazo' : 'Fora do prazo'}
              </span>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Observações (opcional)
            </label>
            <textarea
              rows={2}
              maxLength={BLUEPRINT_LIMITS.observacoesMax}
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 px-5 py-3.5 border-t border-slate-200 bg-slate-50/70">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {saving ? 'Salvando...' : 'Confirmar recebimento'}
          </button>
        </div>
      </form>
    </div>
  );
};
