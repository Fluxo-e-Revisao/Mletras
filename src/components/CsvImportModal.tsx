import React, { useState } from 'react';
import { FileSpreadsheet, Upload, X } from 'lucide-react';
import { EditorialRecordInput } from '../types/editorial';
import { formatBRL, formatDateBR, parseEditorialCSV } from '../lib/editorialUtils';

interface CsvImportModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (rows: EditorialRecordInput[]) => Promise<void>;
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({ open, onClose, onImport }) => {
  const [preview, setPreview] = useState<EditorialRecordInput[]>([]);
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setFileName(file.name);
    try {
      const buffer = await file.arrayBuffer();
      let text = new TextDecoder('utf-8').decode(buffer);
      // Fallback to Windows-1252 if replacement chars appear (common in Brazilian Excel CSV exports)
      if (text.includes('\uFFFD')) {
        text = new TextDecoder('windows-1252').decode(buffer);
      }
      const parsed = parseEditorialCSV(text);
      if (parsed.length === 0) {
        setError('Nenhum registro válido encontrado. Verifique se o CSV possui cabeçalhos como MATÉRIA, RETRANCA e REVISOR(A).');
      }
      setPreview(parsed);
    } catch {
      setError('Não foi possível ler o arquivo selecionado.');
    }
  };

  const handleConfirm = async () => {
    if (preview.length === 0) return;
    setImporting(true);
    setError('');
    try {
      await onImport(preview);
      setPreview([]);
      setFileName('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao importar registros.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Importar planilha CSV</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Exporte a aba do Excel como CSV (separado por ponto e vírgula ou vírgula) para migrar os registros rapidamente.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-6 cursor-pointer hover:border-blue-500 hover:bg-blue-50/30 transition-colors">
            <Upload className="w-7 h-7 text-blue-700 mb-2" />
            <span className="text-sm font-semibold text-slate-800">
              {fileName ? fileName : 'Selecionar arquivo .csv'}
            </span>
            <span className="text-xs text-slate-500 mt-1">
              Reconhecimento automático das colunas da planilha PNLD
            </span>
            <input type="file" accept=".csv,text/csv" onChange={handleFile} className="hidden" />
          </label>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          {preview.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  <FileSpreadsheet className="w-4 h-4 text-blue-700" />
                  {preview.length} registros prontos para importação
                </span>
                <span className="text-xs text-slate-500">Exibindo os 8 primeiros para conferência</span>
              </div>
              <div className="border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Retranca</th>
                      <th className="px-3 py-2 font-semibold">Etapa</th>
                      <th className="px-3 py-2 font-semibold">Prestador</th>
                      <th className="px-3 py-2 font-semibold text-right">Págs</th>
                      <th className="px-3 py-2 font-semibold text-right">Total</th>
                      <th className="px-3 py-2 font-semibold">Envio</th>
                      <th className="px-3 py-2 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {preview.slice(0, 8).map((row, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2 font-mono-tabular text-slate-900 max-w-[220px] truncate">
                          {row.retranca}
                        </td>
                        <td className="px-3 py-2 text-slate-700">{row.etapa}</td>
                        <td className="px-3 py-2 text-slate-700">
                          {row.revisor} · {row.tipoPrestador}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-tabular">{row.quantidadePaginas}</td>
                        <td className="px-3 py-2 text-right font-mono-tabular">{formatBRL(row.valorTotal)}</td>
                        <td className="px-3 py-2 font-mono-tabular">{formatDateBR(row.dataEnvio)}</td>
                        <td className="px-3 py-2">{row.statusMaterial}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-200 bg-slate-50/70">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={preview.length === 0 || importing}
            onClick={handleConfirm}
            className="px-5 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {importing ? 'Importando...' : `Importar ${preview.length} registros`}
          </button>
        </div>
      </div>
    </div>
  );
};
