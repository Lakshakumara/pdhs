import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Permission } from '../constants/permissions';
import { RoleType } from '../models/permission.types';
import { UserFacadeService } from '../services/user-facade.service';

export type AuthStrategy = 'ANY' | 'ALL';

/**
 * Route-level permission guard. Mirrors HasPermissionDirective:
 *
 *   canActivate: [permissionGuard(Permission.AUDIT_VIEW)]
 *   canActivate: [permissionGuard([Permission.SUPPLIER_VIEW, Permission.PROCUREMENT_VIEW])]
 *   canActivate: [permissionGuard([A, B], 'ALL')]
 *
 * Runs AFTER the shell's authGuard, so UserFacadeService.permissions()
 * is already populated (ensureSession() resolves before child guards).
 *
 * Denial redirects to /dashboard.
 * This is defense-in-depth UX only: the backend PermissionGuard is
 * still the source of truth and fails closed.
 */
export const permissionGuard = (
  permissions: Permission | Permission[],
  strategy: AuthStrategy = 'ANY',
): CanActivateFn => {
  return () => {
    const facade = inject(UserFacadeService);
    const router = inject(Router);

    const required = Array.isArray(permissions) ? permissions : [permissions];
    const granted = facade.permissions() ?? [];

    const hasAccess =
      strategy === 'ALL'
        ? required.every((p) => granted.includes(p))
        : required.some((p) => granted.includes(p));

    return hasAccess ? true : router.createUrlTree(['/dashboard']);
  };
};

/**
 * Role gate for the Admin Panel (and anything else PDHS-admin only).
 * Same roles the sidebar's hasAccess('admin') checks.
 */
export const adminGuard: CanActivateFn = () => {
  const facade = inject(UserFacadeService);
  const router = inject(Router);

  return facade.hasAnyRole([RoleType.SUPER_ADMIN_PDHS, RoleType.ADMIN_PDHS])
    ? true
    : router.createUrlTree(['/dashboard']);
};
