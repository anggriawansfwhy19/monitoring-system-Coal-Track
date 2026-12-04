import type { Shipment, User } from '@/types';

const ADMIN_ONLY_PAGES = new Set(['queue', 'master', 'edit', 'users', 'settings']);

export function canAccessPage(role: User['role'], page: string): boolean {
  if (ADMIN_ONLY_PAGES.has(page)) return role === 'admin';
  if (page === 'shipments' || page === 'wizard') return role === 'surveyor';
  return page === 'dashboard' || page === 'detail';
}

export function canAccessShipment(user: User, shipment: Shipment): boolean {
  return user.role === 'admin' || Boolean(user.uid && shipment.createdByUid === user.uid);
}
