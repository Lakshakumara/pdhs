import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { PermissionService, PermissionMeta } from '../../core/auth/permission.service';

/**
 * Admin tab — read-only Roles × Permissions matrix.
 * Data comes from GET /auth/permissions/meta; role defaults live in code
 * (backend role-permissions.ts) and are synced to users automatically.
 * Per-user overrides are managed in User Management.
 */
@Component({
  selector: 'app-admin-roles',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './admin-roles.component.html',
})
export class AdminRolesComponent {
  private readonly permissionService = inject(PermissionService);

  readonly meta = toSignal<PermissionMeta | null>(this.permissionService.getMeta(), {
    initialValue: null,
  });

  roleKeys(m: PermissionMeta): string[] {
    return Object.keys(m.roleMeta);
  }

  hasPermission(m: PermissionMeta, role: string, perm: string): boolean {
    return m.roleDefaults[role]?.includes(perm) ?? false;
  }
}
