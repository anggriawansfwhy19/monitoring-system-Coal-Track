import { describe, expect, it } from 'vitest';
import { canAccessPage, canAccessShipment } from './accessControl';
import type { Shipment, User } from '@/types';

const admin: User = { id: '1001', uid: 'uid-admin', name: 'Admin', role: 'admin' };
const surveyor: User = { id: '1002', uid: 'uid-surveyor', name: 'Surveyor', role: 'surveyor' };
const shipment = { createdByUid: 'uid-surveyor' } as Shipment;

describe('role access control', () => {
  it('limits administrative pages to Admin while keeping operational pages role-specific', () => {
    expect(canAccessPage('surveyor', 'users')).toBe(false);
    expect(canAccessPage('surveyor', 'master')).toBe(false);
    expect(canAccessPage('admin', 'wizard')).toBe(false);
    expect(canAccessPage('surveyor', 'shipments')).toBe(true);
    expect(canAccessPage('admin', 'queue')).toBe(true);
  });

  it('limits shipment detail access to the owning Surveyor', () => {
    expect(canAccessShipment(surveyor, shipment)).toBe(true);
    expect(canAccessShipment({ ...surveyor, uid: 'other-user' }, shipment)).toBe(false);
    expect(canAccessShipment(admin, shipment)).toBe(true);
  });
});
