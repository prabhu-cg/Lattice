/**
 * What each role may do. This only decides what the interface offers; the database
 * enforces the same rules, and the database tests check that the two agree.
 */
export const roles = ['owner', 'admin', 'editor', 'reviewer', 'viewer'] as const;
export type Role = (typeof roles)[number];

const table = {
  view: roles,
  comment: ['owner', 'admin', 'editor', 'reviewer'],
  edit: ['owner', 'admin', 'editor'],
  requestReview: ['owner', 'admin', 'editor'],
  review: ['owner', 'admin', 'reviewer'],
  publish: ['owner', 'admin'],
  manageWorkspaces: ['owner', 'admin'],
  manageMembers: ['owner', 'admin'],
  viewAudit: ['owner', 'admin'],
  exportData: ['owner', 'admin'],
  manageBilling: ['owner'],
  deleteOrganisation: ['owner'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof table;
export const can = (role: Role | undefined, permission: Permission) => !!role && (table[permission] as readonly Role[]).includes(role);

export const roleSummary: Record<Role, string> = {
  owner: 'Everything, including billing and deleting the team.',
  admin: 'Manages people and workspaces, approves and publishes.',
  editor: 'Edits projects, comments and asks for review.',
  reviewer: 'Comments and approves changes. Cannot edit.',
  viewer: 'Reads only.',
};

export interface ReviewState {
  revision: number;
  status: 'open' | 'approved' | 'changes_requested' | 'withdrawn';
}

/** Publishing needs an approval of exactly this revision when the organisation asks for one. */
export const publishBlock = (role: Role | undefined, revision: number, requireApproval: boolean, reviews: ReviewState[]): string | undefined => {
  if (!can(role, 'publish')) return 'Only owners and admins can publish.';
  if (requireApproval && !reviews.some((r) => r.revision === revision && r.status === 'approved')) return 'This revision has not been approved yet.';
  return undefined;
};
