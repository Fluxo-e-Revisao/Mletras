import React, { useState } from 'react';
import { Check, Copy, Database, FolderKanban, UserPlus } from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  Workspace,
  WorkspaceMember,
  WorkspaceRole,
} from '../types/editorial';

interface WorkspaceViewProps {
  currentUserUid: string;
  currentUserEmail: string;
  activeWorkspace: Workspace | null;
  workspaces: Workspace[];
  members: WorkspaceMember[];
  currentRole: WorkspaceRole | null;
  onSwitchWorkspace: (workspaceId: string) => Promise<void>;
  onCreateWorkspace: (name: string, defaultProject: string) => Promise<void>;
  onAddMember: (uid: string, displayName: string, role: WorkspaceRole) => Promise<void>;
  onLoadSampleData: () => Promise<void>;
}

export const WorkspaceView: React.FC<WorkspaceViewProps> = ({
  currentUserUid,
  currentUserEmail,
  activeWorkspace,
  workspaces,
  members,
  currentRole,
  onSwitchWorkspace,
  onCreateWorkspace,
  onAddMember,
  onLoadSampleData,
}) => {
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [newWsName, setNewWsName] = useState('');
  const [newWsProject, setNewWsProject] = useState('PNLD EFAF');
  const [memberUid, setMemberUid] = useState('');
  const [memberName, setMemberName] = useState('');
  const [memberRole, setMemberRole] = useState<WorkspaceRole>('editor');
  const [statusMsg, setStatusMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(key);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const handleCreateWs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWsName.trim()) return;
    setBusy(true);
    setStatusMsg('');
    try {
      await onCreateWorkspace(newWsName.trim(), newWsProject.trim() || 'PNLD');
      setNewWsName('');
      setStatusMsg('Novo espaço de trabalho criado e ativado.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberUid.trim() || !memberName.trim()) return;
    setBusy(true);
    setStatusMsg('');
    try {
      await onAddMember(memberUid.trim(), memberName.trim(), memberRole);
      setMemberUid('');
      setMemberName('');
      setStatusMsg('Colaborador adicionado ao espaço de trabalho.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Não foi possível adicionar o colaborador.');
    } finally {
      setBusy(false);
    }
  };

  const isOwnerOrAdmin = currentRole === 'owner';

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Equipe e espaços de trabalho</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Gerencie projetos editoriais, permissões de acesso da equipe de revisão e dados de demonstração.
        </p>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-sm text-blue-900">
          {statusMsg}
        </div>
      )}

      {/* Identity & Active Workspace */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FolderKanban className="w-4 h-4 text-blue-700" />
              {activeWorkspace?.name ?? 'Espaço de trabalho ativo'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Conta conectada: {currentUserEmail} · Perfil: <strong>{currentRole ?? 'editor'}</strong>
            </p>
          </div>
          {workspaces.length > 1 && (
            <select
              aria-label="Alternar espaço de trabalho"
              value={activeWorkspace?.id ?? ''}
              onChange={(e) => onSwitchWorkspace(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
          <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200">
            <div className="min-w-0 pr-2">
              <span className="text-slate-500 block">Seu ID de usuário (para convites)</span>
              <span className="font-mono-tabular text-slate-900 truncate block">{currentUserUid}</span>
            </div>
            <button
              type="button"
              onClick={() => copyText('uid', currentUserUid)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 shrink-0"
            >
              {copiedField === 'uid' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              Copiar
            </button>
          </div>

          {activeWorkspace && (
            <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="min-w-0 pr-2">
                <span className="text-slate-500 block">ID do espaço de trabalho</span>
                <span className="font-mono-tabular text-slate-900 truncate block">{activeWorkspace.id}</span>
              </div>
              <button
                type="button"
                onClick={() => copyText('ws', activeWorkspace.id)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 shrink-0"
              >
                {copiedField === 'ws' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                Copiar
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Team Members */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900">Membros autorizados ({members.length})</h2>
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
          {members.map((m) => (
            <div key={m.uid} className="flex items-center justify-between px-4 py-2.5 text-sm">
              <div>
                <span className="font-semibold text-slate-900">{m.displayName}</span>
                <span className="text-xs font-mono-tabular text-slate-500 ml-2">{m.uid}</span>
              </div>
              <span className="text-xs font-semibold uppercase tracking-wide text-blue-800">
                {m.role}
              </span>
            </div>
          ))}
        </div>

        {isOwnerOrAdmin && (
          <form onSubmit={handleAddMember} className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">UID do colaborador</label>
              <input
                type="text"
                required
                value={memberUid}
                onChange={(e) => setMemberUid(e.target.value)}
                placeholder="UID copiado pelo colega"
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nome</label>
              <input
                type="text"
                required
                maxLength={120}
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                placeholder="Nome na equipe"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Permissão</label>
              <select
                value={memberRole}
                onChange={(e) => setMemberRole(e.target.value as WorkspaceRole)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="editor">Editor (lançar e validar)</option>
                <option value="viewer">Leitor (apenas visualizar)</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-4 h-4" />
              Adicionar
            </button>
          </form>
        )}
      </div>

      {/* Create Workspace + Load Sample Data */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <form onSubmit={handleCreateWs} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <h2 className="text-base font-bold text-slate-900">Criar novo espaço de trabalho</h2>
          <p className="text-xs text-slate-500">
            Separe acervos diferentes (ex.: PNLD Ensino Médio, Sistemas de Ensino).
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nome do espaço</label>
            <input
              type="text"
              required
              maxLength={BLUEPRINT_LIMITS.workspaceNameMax}
              value={newWsName}
              onChange={(e) => setNewWsName(e.target.value)}
              placeholder="Ex.: PNLD Ensino Médio 2027"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Projeto padrão</label>
            <input
              type="text"
              maxLength={BLUEPRINT_LIMITS.projetoMax}
              value={newWsProject}
              onChange={(e) => setNewWsProject(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            Criar espaço
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Database className="w-4 h-4 text-blue-700" />
              Base de demonstração PNLD
            </h2>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Insere 10 registros representativos de abril a setembro (P0 a Batida Sumário, Bureau e Revisores) para validar imediatamente todos os gráficos e fluxos de trabalho.
            </p>
          </div>
          <button
            type="button"
            disabled={busy || currentRole === 'viewer'}
            onClick={async () => {
              setBusy(true);
              try {
                await onLoadSampleData();
                setStatusMsg('10 registros de exemplo PNLD adicionados com sucesso.');
              } finally {
                setBusy(false);
              }
            }}
            className="self-start px-4 py-2 text-sm font-semibold text-blue-800 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            Carregar exemplo PNLD (10 registros)
          </button>
        </div>
      </div>
    </div>
  );
};
