export type Etapa =
  | 'P0'
  | 'P1'
  | 'P2'
  | 'P3'
  | 'P4'
  | 'BATIDA PDF'
  | 'BATIDAS AVULSAS'
  | 'BATIDA SUMÁRIO';

export const ETAPAS: Etapa[] = [
  'P0',
  'P1',
  'P2',
  'P3',
  'P4',
  'BATIDA PDF',
  'BATIDAS AVULSAS',
  'BATIDA SUMÁRIO',
];

export type TipoPrestador = 'REVISOR' | 'BUREAU';

export type StatusMaterial =
  | 'Enviado'
  | 'Em Revisão'
  | 'Recebido'
  | 'Validado'
  | 'Atrasado'
  | 'Cancelado';

export const STATUS_MATERIAIS: StatusMaterial[] = [
  'Enviado',
  'Em Revisão',
  'Recebido',
  'Validado',
  'Atrasado',
  'Cancelado',
];

export type StatusPagamento = 'Pendente' | 'Agendado' | 'Efetuado';

export const STATUS_PAGAMENTOS: StatusPagamento[] = [
  'Pendente',
  'Agendado',
  'Efetuado',
];

export const MATERIAS_SUGESTAO = [
  'Arte',
  'Ciências',
  'Educação Física',
  'Geografia',
  'História',
  'Língua Inglesa',
  'Língua Portuguesa',
  'Matemática',
];

export const ANOS_SERIES_SUGESTAO = [
  '1º Ano',
  '2º Ano',
  '3º Ano',
  '4º Ano',
  '5º Ano',
  '6º Ano',
  '7º Ano',
  '8º Ano',
  '9º Ano',
  '1ª Série EM',
  '2ª Série EM',
  '3ª Série EM',
];

export const LIVROS_SUGESTAO = ['LE', 'MP', 'LP', 'LA'];

export const BLUEPRINT_LIMITS = {
  idMax: 128,
  idPattern: /^[a-zA-Z0-9_\-]+$/,
  materiaMax: 80,
  retrancaMax: 160,
  projetoMax: 80,
  anoSerieMax: 40,
  unidadeMax: 40,
  capituloMax: 40,
  livroMax: 20,
  revisorMax: 120,
  observacoesMax: 1000,
  workspaceNameMax: 120,
  especialidadeMax: 120,
  maxPaginas: 50000,
  maxValorPorPagina: 10000,
} as const;

export interface EditorialRecordInput {
  materia: string;
  retranca: string;
  projeto: string;
  anoSerie: string;
  unidade: string;
  capitulo: string;
  livro: string;
  etapa: Etapa;
  revisor: string;
  tipoPrestador: TipoPrestador;
  statusMaterial: StatusMaterial;
  quantidadePaginas: number;
  valorPorPagina: number;
  valorTotal: number;
  dataEnvio: string; // YYYY-MM-DD
  dataEntregaEstipulada: string; // YYYY-MM-DD
  dataRecebimento: string; // YYYY-MM-DD or ""
  statusPagamento: StatusPagamento;
  dataPagamento: string; // YYYY-MM-DD or ""
  observacoes: string;
}

export interface EditorialRecord extends EditorialRecordInput {
  id: string;
  workspaceId: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProviderProfileInput {
  nome: string;
  tipoPrestador: TipoPrestador;
  valorPadraoPagina: number;
  especialidade: string;
  ativo: boolean;
}

export interface ProviderProfile extends ProviderProfileInput {
  id: string;
  workspaceId: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type WorkspaceRole = 'owner' | 'editor' | 'viewer';

export interface WorkspaceMember {
  uid: string;
  workspaceId: string;
  displayName: string;
  role: WorkspaceRole;
  addedBy: string;
  createdAt?: unknown;
}

export interface Workspace {
  id: string;
  name: string;
  ownerId: string;
  defaultProject: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  activeWorkspaceId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkspaceLists {
  workspaceId: string;
  updatedBy: string;
  projetos: string[];
  materias: string[];
  anosSeries: string[];
  unidades: string[];
  capitulos: string[];
  livros: string[];
  updatedAt?: unknown;
}

export type EditableListKey =
  | 'projetos'
  | 'materias'
  | 'anosSeries'
  | 'unidades'
  | 'capitulos'
  | 'livros';

export const DEFAULT_WORKSPACE_LISTS: Omit<WorkspaceLists, 'workspaceId' | 'updatedBy' | 'updatedAt'> = {
  projetos: ['PNLD EFAF', 'PNLD', 'PNLD EM', 'PNLD AI'],
  materias: [
    'Arte',
    'Ciências',
    'Educação Física',
    'Geografia',
    'História',
    'Língua Inglesa',
    'Língua Portuguesa',
    'Matemática',
  ],
  anosSeries: [
    '1º Ano',
    '2º Ano',
    '3º Ano',
    '4º Ano',
    '5º Ano',
    '6º Ano',
    '7º Ano',
    '8º Ano',
    '9º Ano',
    '1ª Série EM',
    '2ª Série EM',
    '3ª Série EM',
  ],
  unidades: ['U1', 'U2', 'U3', 'U4', 'U5', 'U6', 'U7', 'U8'],
  capitulos: [
    'C1',
    'C2',
    'C3',
    'C4',
    'C5',
    'C6',
    'C7',
    'C8',
    'C9',
    'C10',
    'C11',
    'C12',
    'SUMÁRIO',
  ],
  livros: ['LE', 'MP', 'LP', 'LA'],
};

