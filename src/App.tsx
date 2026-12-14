import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { LogOut, Plus } from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType, testConnection } from './lib/firebase';
import {
  DEFAULT_WORKSPACE_LISTS,
  EditableListKey,
  EditorialRecord,
  EditorialRecordInput,
  ProviderProfile,
  ProviderProfileInput,
  StatusMaterial,
  UserProfile,
  Workspace,
  WorkspaceLists,
  WorkspaceMember,
  WorkspaceRole,
} from './types/editorial';
import { SAMPLE_PNLD_RECORDS, sanitizeRecordInput, todayISO } from './lib/editorialUtils';
import { RecordsView } from './components/RecordsView';
import { IndicatorsView } from './components/IndicatorsView';
import { ProvidersView } from './components/ProvidersView';
import { WorkspaceView } from './components/WorkspaceView';
import { RecordModal } from './components/RecordModal';
import { ReceiveModal } from './components/ReceiveModal';
import { CsvImportModal } from './components/CsvImportModal';

type AppTab = 'envios' | 'indicadores' | 'prestadores' | 'equipe';

function BrandMark() {
  return (
    <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <rect width="28" height="28" rx="6" fill="#E6453A" />
      <path d="M7 9.5C7 8.67 7.67 8 8.5 8H13.5V19.5H8.5C7.67 19.5 7 18.83 7 18V9.5Z" fill="#FFFFFF" />
      <path d="M14.5 8H19.5C20.33 8 21 8.67 21 9.5V18C21 18.83 20.33 19.5 19.5 19.5H14.5V8Z" fill="#DBEAFE" />
      <rect x="6" y="21" width="16" height="2" rx="1" fill="#1E3A8A" />
    </svg>
  );
}

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState('');

  const [activeTab, setActiveTab] = useState<AppTab>('envios');
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('');
  const [activeWorkspace, setActiveWorkspace] = useState<Workspace | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [providers, setProviders] = useState<ProviderProfile[]>([]);
  const [lists, setLists] = useState<typeof DEFAULT_WORKSPACE_LISTS>(DEFAULT_WORKSPACE_LISTS);
  const [records, setRecords] = useState<EditorialRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<EditorialRecord | null>(null);
  const [receivingRecord, setReceivingRecord] = useState<EditorialRecord | null>(null);
  const [csvModalOpen, setCsvModalOpen] = useState(false);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const bootstrapUserWorkspace = useCallback(async (fbUser: User) => {
    const uid = fbUser.uid;
    const userPath = `users/${uid}`;
    let wsId = `ws_${uid}`;

    try {
      const userSnap = await getDoc(doc(db, 'users', uid));
      if (userSnap.exists()) {
        const data = userSnap.data() as UserProfile;
        if (data.activeWorkspaceId) {
          wsId = data.activeWorkspaceId;
        }
      } else {
        const batch = writeBatch(db);
        const displayName = (fbUser.displayName || fbUser.email || 'Equipe Revisão').slice(0, 120);
        batch.set(doc(db, 'workspaces', wsId), {
          id: wsId,
          name: 'PNLD — Departamento de Revisão',
          ownerId: uid,
          defaultProject: 'PNLD EFAF',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'workspaces', wsId, 'members', uid), {
          uid,
          workspaceId: wsId,
          displayName,
          role: 'owner',
          addedBy: uid,
          createdAt: serverTimestamp(),
        });
        batch.set(doc(db, 'users', uid), {
          uid,
          email: fbUser.email || 'usuario@editora.local',
          displayName,
          activeWorkspaceId: wsId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      }

      // Ensure active workspace still exists; if not, fallback to personal ws_${uid}
      let wsSnap = await getDoc(doc(db, 'workspaces', wsId));
      if (!wsSnap.exists()) {
        wsId = `ws_${uid}`;
        wsSnap = await getDoc(doc(db, 'workspaces', wsId));
      }

      if (wsSnap.exists()) {
        setActiveWorkspace(wsSnap.data() as Workspace);
      }
      setActiveWorkspaceId(wsId);

      // Load owned workspaces for switcher
      const ownedQ = query(
        collection(db, 'workspaces'),
        where('ownerId', '==', uid),
        limit(20),
      );
      const ownedSnap = await getDocs(ownedQ);
      const ownedList = ownedSnap.docs.map((d) => d.data() as Workspace);
      if (wsSnap.exists() && !ownedList.some((w) => w.id === wsId)) {
        ownedList.unshift(wsSnap.data() as Workspace);
      }
      setWorkspaces(ownedList);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, userPath);
    }
  }, []);

  useEffect(() => {
    if (!authReady || !user) {
      setActiveWorkspaceId('');
      setActiveWorkspace(null);
      setRecords([]);
      setProviders([]);
      setMembers([]);
      return;
    }
    bootstrapUserWorkspace(user);
  }, [authReady, user, bootstrapUserWorkspace]);

  const loadWorkspaceAuxiliary = useCallback(async (wsId: string) => {
    if (!wsId) return;
    try {
      const [membersSnap, providersSnap, listsSnap] = await Promise.all([
        getDocs(query(collection(db, 'workspaces', wsId, 'members'), limit(100))),
        getDocs(query(collection(db, 'workspaces', wsId, 'providers'), limit(200))),
        getDoc(doc(db, 'workspaces', wsId, 'settings', 'lists')),
      ]);
      setMembers(membersSnap.docs.map((d) => d.data() as WorkspaceMember));
      setProviders(
        providersSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ProviderProfile, 'id'>),
        })),
      );
      if (listsSnap.exists()) {
        const d = listsSnap.data() as WorkspaceLists;
        setLists({
          projetos: d.projetos?.length ? d.projetos : DEFAULT_WORKSPACE_LISTS.projetos,
          materias: d.materias?.length ? d.materias : DEFAULT_WORKSPACE_LISTS.materias,
          anosSeries: d.anosSeries?.length ? d.anosSeries : DEFAULT_WORKSPACE_LISTS.anosSeries,
          unidades: d.unidades?.length ? d.unidades : DEFAULT_WORKSPACE_LISTS.unidades,
          capitulos: d.capitulos?.length ? d.capitulos : DEFAULT_WORKSPACE_LISTS.capitulos,
          livros: d.livros?.length ? d.livros : DEFAULT_WORKSPACE_LISTS.livros,
        });
      } else {
        setLists(DEFAULT_WORKSPACE_LISTS);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `workspaces/${wsId}`);
    }
  }, []);

  // Live subscription on records of activeWorkspaceId
  useEffect(() => {
    if (!authReady || !user || !activeWorkspaceId) return;

    setLoadingData(true);
    loadWorkspaceAuxiliary(activeWorkspaceId);

    const recordsPath = `workspaces/${activeWorkspaceId}/records`;
    const q = query(
      collection(db, 'workspaces', activeWorkspaceId, 'records'),
      orderBy('dataEnvio', 'desc'),
      limit(1000),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<EditorialRecord, 'id'>),
        }));
        setRecords(list);
        setLoadingData(false);
      },
      (error) => {
        setLoadingData(false);
        handleFirestoreError(error, OperationType.LIST, recordsPath);
      },
    );
    return unsub;
  }, [authReady, user, activeWorkspaceId, loadWorkspaceAuxiliary]);

  const currentRole: WorkspaceRole | null = useMemo(() => {
    if (!user) return null;
    const found = members.find((m) => m.uid === user.uid);
    return found?.role ?? (activeWorkspace?.ownerId === user.uid ? 'owner' : 'editor');
  }, [user, members, activeWorkspace]);

  const canEdit = currentRole === 'owner' || currentRole === 'editor';

  const knownReviewers = useMemo(() => {
    const map = new Map<string, { nome: string; tipoPrestador: 'REVISOR' | 'BUREAU'; valorPorPagina: number }>();
    for (const r of records) {
      const key = r.revisor.trim().toUpperCase();
      if (!key || map.has(key)) continue;
      map.set(key, {
        nome: r.revisor,
        tipoPrestador: r.tipoPrestador,
        valorPorPagina: r.valorPorPagina,
      });
    }
    return Array.from(map.values());
  }, [records]);

  const handleLogin = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Falha ao autenticar com o Google.');
    }
  };

  const handleSaveRecord = async (input: EditorialRecordInput, keepOpen: boolean) => {
    if (!user || !activeWorkspaceId) return;
    const clean = sanitizeRecordInput(input);
    const recordsPath = `workspaces/${activeWorkspaceId}/records`;
    try {
      if (editingRecord) {
        await updateDoc(doc(db, 'workspaces', activeWorkspaceId, 'records', editingRecord.id), {
          ...clean,
          updatedAt: serverTimestamp(),
        });
      } else {
        const newId = makeSafeId('rec');
        await setDoc(doc(db, 'workspaces', activeWorkspaceId, 'records', newId), {
          ...clean,
          workspaceId: activeWorkspaceId,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (!keepOpen) {
        setRecordModalOpen(false);
        setEditingRecord(null);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, recordsPath);
    }
  };

  const handleDeleteRecord = async (rec: EditorialRecord) => {
    if (!activeWorkspaceId) return;
    const path = `workspaces/${activeWorkspaceId}/records/${rec.id}`;
    try {
      await deleteDoc(doc(db, 'workspaces', activeWorkspaceId, 'records', rec.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const handleReceiveConfirm = async (
    rec: EditorialRecord,
    payload: { dataRecebimento: string; statusMaterial: StatusMaterial; observacoes: string },
  ) => {
    if (!activeWorkspaceId) return;
    const path = `workspaces/${activeWorkspaceId}/records/${rec.id}`;
    try {
      await updateDoc(doc(db, 'workspaces', activeWorkspaceId, 'records', rec.id), {
        statusMaterial: payload.statusMaterial,
        dataRecebimento: payload.dataRecebimento,
        observacoes: payload.observacoes,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleQuickValidate = async (rec: EditorialRecord) => {
    if (!activeWorkspaceId) return;
    const path = `workspaces/${activeWorkspaceId}/records/${rec.id}`;
    try {
      await updateDoc(doc(db, 'workspaces', activeWorkspaceId, 'records', rec.id), {
        statusMaterial: 'Validado',
        dataRecebimento: rec.dataRecebimento || todayISO(),
        observacoes: rec.observacoes,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleQuickPay = async (rec: EditorialRecord) => {
    if (!activeWorkspaceId) return;
    const path = `workspaces/${activeWorkspaceId}/records/${rec.id}`;
    try {
      await updateDoc(doc(db, 'workspaces', activeWorkspaceId, 'records', rec.id), {
        statusPagamento: 'Efetuado',
        dataPagamento: todayISO(),
        observacoes: rec.observacoes,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleBatchValidate = async (selected: EditorialRecord[]) => {
    if (!activeWorkspaceId || selected.length === 0) return;
    const path = `workspaces/${activeWorkspaceId}/records`;
    try {
      const today = todayISO();
      for (let i = 0; i < selected.length; i += 400) {
        const chunk = selected.slice(i, i + 400);
        const batch = writeBatch(db);
        for (const rec of chunk) {
          if (rec.statusMaterial === 'Cancelado') continue;
          batch.update(doc(db, 'workspaces', activeWorkspaceId, 'records', rec.id), {
            statusMaterial: 'Validado',
            dataRecebimento: rec.dataRecebimento || today,
            observacoes: rec.observacoes,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleBatchPay = async (selected: EditorialRecord[]) => {
    if (!activeWorkspaceId || selected.length === 0) return;
    const path = `workspaces/${activeWorkspaceId}/records`;
    try {
      const today = todayISO();
      for (let i = 0; i < selected.length; i += 400) {
        const chunk = selected.slice(i, i + 400);
        const batch = writeBatch(db);
        for (const rec of chunk) {
          if (rec.statusMaterial === 'Cancelado') continue;
          batch.update(doc(db, 'workspaces', activeWorkspaceId, 'records', rec.id), {
            statusPagamento: 'Efetuado',
            dataPagamento: today,
            observacoes: rec.observacoes,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleImportCSV = async (rows: EditorialRecordInput[]) => {
    if (!user || !activeWorkspaceId || rows.length === 0) return;
    const path = `workspaces/${activeWorkspaceId}/records`;
    try {
      for (let i = 0; i < rows.length; i += 400) {
        const chunk = rows.slice(i, i + 400);
        const batch = writeBatch(db);
        for (const row of chunk) {
          const clean = sanitizeRecordInput(row);
          const id = makeSafeId('csv');
          batch.set(doc(db, 'workspaces', activeWorkspaceId, 'records', id), {
            ...clean,
            workspaceId: activeWorkspaceId,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleLoadSampleData = async () => {
    await handleImportCSV(SAMPLE_PNLD_RECORDS);
  };

  const handleSaveProvider = async (input: ProviderProfileInput, existingId?: string) => {
    if (!user || !activeWorkspaceId) return;
    const path = `workspaces/${activeWorkspaceId}/providers`;
    try {
      if (existingId) {
        await updateDoc(doc(db, 'workspaces', activeWorkspaceId, 'providers', existingId), {
          ...input,
          updatedAt: serverTimestamp(),
        });
      } else {
        const id = makeSafeId('prov');
        await setDoc(doc(db, 'workspaces', activeWorkspaceId, 'providers', id), {
          ...input,
          workspaceId: activeWorkspaceId,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await loadWorkspaceAuxiliary(activeWorkspaceId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const handleDeleteProvider = async (providerId: string) => {
    if (!activeWorkspaceId) return;
    const path = `workspaces/${activeWorkspaceId}/providers/${providerId}`;
    try {
      await deleteDoc(doc(db, 'workspaces', activeWorkspaceId, 'providers', providerId));
      await loadWorkspaceAuxiliary(activeWorkspaceId);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const handleSaveLists = async (nextLists: typeof DEFAULT_WORKSPACE_LISTS) => {
    if (!user || !activeWorkspaceId) return;
    const path = `workspaces/${activeWorkspaceId}/settings/lists`;
    try {
      await setDoc(doc(db, 'workspaces', activeWorkspaceId, 'settings', 'lists'), {
        workspaceId: activeWorkspaceId,
        updatedBy: user.uid,
        projetos: nextLists.projetos,
        materias: nextLists.materias,
        anosSeries: nextLists.anosSeries,
        unidades: nextLists.unidades,
        capitulos: nextLists.capitulos,
        livros: nextLists.livros,
        updatedAt: serverTimestamp(),
      });
      setLists(nextLists);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const handleQuickAddListOption = async (key: EditableListKey, value: string) => {
    const clean = value.trim();
    if (!clean) return;
    const current = lists[key] || [];
    if (current.some((item) => item.toLowerCase() === clean.toLowerCase())) return;
    if (current.length >= 100) return;
    await handleSaveLists({
      ...lists,
      [key]: [...current, clean],
    });
  };

  const handleSwitchWorkspace = async (wsId: string) => {
    if (!user) return;
    const path = `users/${user.uid}`;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        activeWorkspaceId: wsId,
        updatedAt: serverTimestamp(),
      });
      const wsSnap = await getDoc(doc(db, 'workspaces', wsId));
      if (wsSnap.exists()) {
        setActiveWorkspace(wsSnap.data() as Workspace);
      }
      setActiveWorkspaceId(wsId);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleCreateWorkspace = async (name: string, defaultProject: string) => {
    if (!user) return;
    const wsId = makeSafeId('ws');
    const path = `workspaces/${wsId}`;
    try {
      const batch = writeBatch(db);
      const displayName = (user.displayName || user.email || 'Equipe Revisão').slice(0, 120);
      batch.set(doc(db, 'workspaces', wsId), {
        id: wsId,
        name,
        ownerId: user.uid,
        defaultProject,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'workspaces', wsId, 'members', user.uid), {
        uid: user.uid,
        workspaceId: wsId,
        displayName,
        role: 'owner',
        addedBy: user.uid,
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', user.uid), {
        activeWorkspaceId: wsId,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await bootstrapUserWorkspace(user);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleAddMember = async (uid: string, displayName: string, role: WorkspaceRole) => {
    if (!user || !activeWorkspaceId) return;
    const path = `workspaces/${activeWorkspaceId}/members/${uid}`;
    try {
      await setDoc(doc(db, 'workspaces', activeWorkspaceId, 'members', uid), {
        uid,
        workspaceId: activeWorkspaceId,
        displayName,
        role,
        addedBy: user.uid,
        createdAt: serverTimestamp(),
      });
      await loadWorkspaceAuxiliary(activeWorkspaceId);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-8 h-8 border-2 border-blue-700 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
        <header className="bg-white border-b border-slate-200">
          <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
            <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
              <BrandMark />
              <span className="font-display text-lg font-bold text-blue-950 tracking-tight">
                Multiverso das Letras
              </span>
            </div>
            <button
              type="button"
              onClick={handleLogin}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              Entrar com Google
            </button>
          </div>
        </header>

        <main className="max-w-5xl mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-5">
            <h1 className="text-3xl sm:text-4xl font-extrabold text-blue-950 tracking-tight leading-tight [text-wrap:balance]">
              Controle de envios e recebimentos — Departamento de Revisão
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              Sistema interno da editora para registro de materiais enviados a revisores individuais e bureaus, acompanhamento de prazos, validação de entregas, controle de pagamentos e consulta de indicadores operacionais.
            </p>
            {authError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                {authError}
              </div>
            )}
            <div className="pt-2">
              <button
                type="button"
                onClick={handleLogin}
                className="px-6 py-3 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
              >
                Acessar sistema
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Funcionalidades</h2>
            <ul className="space-y-3 text-sm text-slate-600">
              <li className="flex items-start gap-2.5">
                <span className="font-mono-tabular font-bold text-blue-700">01.</span>
                <span>Registro de envios com geração de retranca, cálculo do valor total e apuração de lead time.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-mono-tabular font-bold text-blue-700">02.</span>
                <span>Atualização de recebimento, validação de material e pagamento individual ou em lote.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-mono-tabular font-bold text-blue-700">03.</span>
                <span>Importação e exportação em CSV com mapeamento das colunas da planilha de controle.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-mono-tabular font-bold text-blue-700">04.</span>
                <span>Configuração das listas suspensas, cadastro de revisores, bureaus e tarifas por página.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-mono-tabular font-bold text-blue-700">05.</span>
                <span>Indicadores de visão geral, comparativo Bureau x Revisores por etapa e gráficos mensais.</span>
              </li>
            </ul>
          </div>
        </main>

        <footer className="border-t border-slate-200 bg-white py-4 px-6 text-center text-xs text-slate-500">
          Multiverso das Letras · Departamento de Revisão Editorial
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#envios"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('envios');
            }}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <BrandMark />
            <span className="font-display text-lg font-bold text-blue-950 tracking-tight">
              Multiverso das Letras
            </span>
          </a>

          {/* Zone 2: Single-line Text Navigation Links */}
          <nav className="hidden md:flex items-center gap-6">
            {(
              [
                ['envios', 'Envios'],
                ['indicadores', 'Indicadores'],
                ['prestadores', 'Listas e Revisores'],
                ['equipe', 'Equipe'],
              ] as Array<[AppTab, string]>
            ).map(([tabKey, label]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setActiveTab(tabKey)}
                className={`py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tabKey
                    ? 'border-blue-700 text-blue-900 font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary Action + Sign Out */}
          <div className="flex items-center gap-3 shrink-0">
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setEditingRecord(null);
                  setRecordModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Novo envio
              </button>
            )}
            <button
              type="button"
              onClick={() => signOut(auth)}
              aria-label="Sair da conta"
              title={`Sair (${user.email ?? ''})`}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile Nav Row */}
        <div className="md:hidden border-t border-slate-100 px-4 flex items-center gap-4 overflow-x-auto">
          {(
            [
              ['envios', 'Envios'],
              ['indicadores', 'Indicadores'],
              ['prestadores', 'Listas e Revisores'],
              ['equipe', 'Equipe'],
            ] as Array<[AppTab, string]>
          ).map(([tabKey, label]) => (
            <button
              key={tabKey}
              type="button"
              onClick={() => setActiveTab(tabKey)}
              className={`py-2.5 text-xs font-medium border-b-2 whitespace-nowrap shrink-0 ${
                activeTab === tabKey
                  ? 'border-blue-700 text-blue-900 font-semibold'
                  : 'border-transparent text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'envios' && (
          <RecordsView
            records={records}
            loading={loadingData}
            canEdit={canEdit}
            onNewRecord={() => {
              setEditingRecord(null);
              setRecordModalOpen(true);
            }}
            onEditRecord={(rec) => {
              setEditingRecord(rec);
              setRecordModalOpen(true);
            }}
            onDeleteRecord={handleDeleteRecord}
            onOpenReceiveModal={(rec) => setReceivingRecord(rec)}
            onQuickValidate={handleQuickValidate}
            onQuickPay={handleQuickPay}
            onBatchValidate={handleBatchValidate}
            onBatchPay={handleBatchPay}
            onOpenCsvImport={() => setCsvModalOpen(true)}
            onLoadSampleData={handleLoadSampleData}
          />
        )}

        {activeTab === 'indicadores' && (
          <IndicatorsView
            records={records}
            canEdit={canEdit}
            onLoadSampleData={handleLoadSampleData}
          />
        )}

        {activeTab === 'prestadores' && (
          <ProvidersView
            providers={providers}
            records={records}
            lists={lists}
            canEdit={canEdit}
            onSaveProvider={handleSaveProvider}
            onDeleteProvider={handleDeleteProvider}
            onSaveLists={handleSaveLists}
          />
        )}

        {activeTab === 'equipe' && (
          <WorkspaceView
            currentUserUid={user.uid}
            currentUserEmail={user.email || ''}
            activeWorkspace={activeWorkspace}
            workspaces={workspaces}
            members={members}
            currentRole={currentRole}
            onSwitchWorkspace={handleSwitchWorkspace}
            onCreateWorkspace={handleCreateWorkspace}
            onAddMember={handleAddMember}
            onLoadSampleData={handleLoadSampleData}
          />
        )}
      </main>

      <RecordModal
        open={recordModalOpen}
        initialRecord={editingRecord}
        defaultProject={activeWorkspace?.defaultProject || 'PNLD EFAF'}
        providers={providers}
        knownReviewers={knownReviewers}
        lists={lists}
        onClose={() => {
          setRecordModalOpen(false);
          setEditingRecord(null);
        }}
        onSave={handleSaveRecord}
        onQuickCreateProvider={handleSaveProvider}
        onQuickAddListOption={handleQuickAddListOption}
        onOpenListsManager={() => setActiveTab('prestadores')}
      />

      <ReceiveModal
        record={receivingRecord}
        onClose={() => setReceivingRecord(null)}
        onConfirm={handleReceiveConfirm}
      />

      <CsvImportModal
        open={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        onImport={handleImportCSV}
      />
    </div>
  );
}
