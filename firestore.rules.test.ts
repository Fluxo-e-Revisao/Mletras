/**
 * Security Rules Verification Suite (Dirty Dozen Payloads)
 * Intended for execution with @firebase/rules-unit-testing against Firestore emulator.
 */

export const DIRTY_DOZEN_PAYLOADS = [
  {
    name: '01_unauthenticated_list_records',
    operation: 'list',
    path: '/workspaces/ws_test/records',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '02_unverified_email_create_record',
    operation: 'create',
    path: '/workspaces/ws_test/records/rec_1',
    auth: { uid: 'user_1', token: { email_verified: false } },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '03_shadow_field_create_record',
    operation: 'create',
    path: '/workspaces/ws_test/records/rec_2',
    auth: { uid: 'user_1', token: { email_verified: true } },
    payload: {
      workspaceId: 'ws_test',
      createdBy: 'user_1',
      isAdminApproved: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '04_shadow_field_update_record',
    operation: 'update',
    path: '/workspaces/ws_test/records/rec_1',
    auth: { uid: 'user_1', token: { email_verified: true } },
    payload: {
      statusMaterial: 'Validado',
      verifiedOverride: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '05_identity_spoofing_createdBy',
    operation: 'create',
    path: '/workspaces/ws_test/records/rec_3',
    auth: { uid: 'user_1', token: { email_verified: true } },
    payload: {
      workspaceId: 'ws_test',
      createdBy: 'user_victim',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '06_privilege_escalation_member_role',
    operation: 'update',
    path: '/workspaces/ws_test/members/user_viewer',
    auth: { uid: 'user_viewer', token: { email_verified: true } },
    payload: { role: 'owner' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '07_pii_leak_cross_user_read',
    operation: 'get',
    path: '/users/user_victim',
    auth: { uid: 'user_attacker', token: { email_verified: true } },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '08_id_poisoning_record_id',
    operation: 'create',
    path: '/workspaces/ws_test/records/bad$id!script',
    auth: { uid: 'user_1', token: { email_verified: true } },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '09_resource_exhaustion_observacoes',
    operation: 'create',
    path: '/workspaces/ws_test/records/rec_4',
    auth: { uid: 'user_1', token: { email_verified: true } },
    payload: { observacoes: 'x'.repeat(1005) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10_timestamp_forgery_createdAt',
    operation: 'create',
    path: '/workspaces/ws_test/records/rec_5',
    auth: { uid: 'user_1', token: { email_verified: true } },
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11_terminal_state_bypass_canceled_record',
    operation: 'update',
    path: '/workspaces/ws_test/records/rec_canceled',
    auth: { uid: 'user_editor', token: { email_verified: true } },
    payload: { statusMaterial: 'Validado' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12_orphan_workspace_without_member_batch',
    operation: 'create',
    path: '/workspaces/ws_orphan',
    auth: { uid: 'user_1', token: { email_verified: true } },
    payload: { id: 'ws_orphan', name: 'Orphan', ownerId: 'user_1', defaultProject: 'PNLD' },
    expected: 'PERMISSION_DENIED',
  },
];
