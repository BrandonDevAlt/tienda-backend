import { describe, expect, it } from 'vitest';
import { resolveActiveMembership } from './users.repository.js';

const memberships = [
  { tenantId: 'tenant-a', name: 'A' },
  { tenantId: 'tenant-b', name: 'B' },
];

describe('resolveActiveMembership', () => {
  it('defaults to the first membership when no tenant was requested', () => {
    expect(resolveActiveMembership(memberships, undefined)).toEqual(
      memberships[0],
    );
  });

  it('returns the requested membership when it is still active', () => {
    expect(resolveActiveMembership(memberships, 'tenant-b')).toEqual(
      memberships[1],
    );
  });

  it('rejects a requested tenant that is no longer a membership', () => {
    expect(resolveActiveMembership(memberships, 'tenant-gone')).toBeUndefined();
  });

  it('has no active membership when the user has none', () => {
    expect(resolveActiveMembership([], 'tenant-a')).toBeUndefined();
  });
});
