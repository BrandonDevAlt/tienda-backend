export interface TenantContextPort {
  setActiveContext(
    sessionId: string,
    userId: string,
    tenantId: string,
    branchId: string | null,
  ): Promise<boolean>;
}

export const TENANT_CONTEXT_PORT = Symbol('TENANT_CONTEXT_PORT');
