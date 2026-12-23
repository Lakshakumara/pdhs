import { Routes } from '@angular/router';
import { Permission } from './core/constants/permissions';
import { authGuard } from './core/guards/auth.guard';
import { adminGuard, permissionGuard } from './core/guards/permission.guard';
import { ShellComponent } from './layout/shell.component';

export const routes: Routes = [
  // ─────────────────────────────────────────────────────────────────────
  // PUBLIC: Login page
  // Rendered standalone — NO sidebar/header. This sits outside the
  // ShellComponent entirely, so it gets a clean full-screen layout
  // appropriate for a medical app's entry point.
  // ─────────────────────────────────────────────────────────────────────
  {
    path: 'login',
    loadComponent: () => import('./auth/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'forgot-password',
    loadComponent: () =>
      import('./auth/forgot-password/forgot-password.component').then(
        (m) => m.ForgotPasswordComponent,
      ),
  },
  {
    path: 'reset-password',
    loadComponent: () =>
      import('./auth/reset-password/reset-password.component').then(
        (m) => m.ResetPasswordComponent,
      ),
  },

  // ─────────────────────────────────────────────────────────────────────
  // AUTHENTICATED APP SHELL
  // Every protected feature route is nested as a child here.
  // ShellComponent renders the sidebar + header + its own <router-outlet>,
  // into which these children are loaded.
  //
  // authGuard runs on this parent route and therefore protects ALL
  // children below. Ensure authGuard redirects unauthenticated users
  // to '/login' (e.g. `return router.createUrlTree(['/login']);`).
  // ─────────────────────────────────────────────────────────────────────
  {
    path: '',
    loadComponent: () => import('./layout/shell.component').then((m) => m.ShellComponent),
    canActivate: [authGuard],
    children: [
      // Default landing page once inside the shell
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },

      // ───────────────────────────────────────────────────────────────
      // Route guards below mirror the sidebar's *appHasPermission /
      // hasAccess('admin') checks so a typed URL can't bypass them.
      // They run after authGuard (parent), so the session + permission
      // list is already loaded. Backend PermissionGuard still fails
      // closed — these are defense-in-depth, not the source of truth.
      // ───────────────────────────────────────────────────────────────
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
      },
      {
        path: 'institute',
        canActivate: [permissionGuard(Permission.INSTITUTE_VIEW)],
        loadComponent: () =>
          import('./features/institute/institute.component').then((m) => m.InstituteComponent),
      },
      {
        path: 'stations',
        canActivate: [permissionGuard(Permission.STATION_VIEW)],
        loadComponent: () =>
          import('./features/stations/stations.component').then((m) => m.StationsComponent),
      },
      {
        path: 'inventory',
        canActivate: [permissionGuard(Permission.INVENTORY_VIEW)],
        loadComponent: () =>
          import('./features/inventory/inventory.component').then((m) => m.InventoryComponent),
      },
      {
        path: 'equipment',
        canActivate: [permissionGuard(Permission.EQUIPMENT_VIEW)],
        loadComponent: () =>
          import('./features/equipment/equipment.component').then((m) => m.EquipmentComponent),
      },
      {
        path: 'repairs',
        canActivate: [permissionGuard(Permission.REPAIR_REQUEST_VIEW)],
        loadComponent: () =>
          import('./features/repairs/repairs.component').then((m) => m.RepairsComponent),
      },
      {
        path: 'supplier',
        canActivate: [permissionGuard([Permission.SUPPLIER_VIEW, Permission.PROCUREMENT_VIEW])],
        loadComponent: () =>
          import('./features/supplier/supplier.component').then((m) => m.SupplierComponent),
      },
      {
        path: 'procurement',
        canActivate: [permissionGuard(Permission.PROCUREMENT_VIEW)],
        loadComponent: () =>
          import('./features/procurement/procurement.component').then(
            (m) => m.ProcurementComponent,
          ),
      },
      {
        path: 'audit',
        canActivate: [permissionGuard(Permission.AUDIT_VIEW)],
        loadComponent: () =>
          import('./features/audit/audit.component').then((m) => m.AuditComponent),
      },
      {
        path: 'usermanagement',
        canActivate: [permissionGuard(Permission.USER_VIEW)],
        loadComponent: () =>
          import('./features/users/users.component').then((m) => m.UsersComponent),
      },
      {
        path: 'admin',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/admin/admin.component').then((m) => m.AdminComponent),
      },
      {
        path: 'admin/users',
        canActivate: [permissionGuard(Permission.USER_UPDATE)],
        loadComponent: () =>
          import('./features/users/users.component').then((m) => m.UsersComponent),
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────
  // FALLBACK
  // Unknown paths fall back to the shell's dashboard. If the user isn't
  // authenticated, authGuard on the '' parent route above will catch
  // this and redirect to /login.
  // ─────────────────────────────────────────────────────────────────────
  { path: '**', redirectTo: 'dashboard' },
];
