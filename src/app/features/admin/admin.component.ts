import { Component } from '@angular/core';
import { TabsModule } from 'primeng/tabs';
import { AdminDistrictsComponent } from './admin-districts.component';
import { AdminRolesComponent } from './admin-roles.component';

/**
 * Admin Panel (route /admin, adminGuard → SUPER_ADMIN_PDHS | ADMIN_PDHS).
 * System configuration & governance only — feature data lives in its own
 * nav pages (Users → /admin/users, Audit → /audit, etc.).
 */
@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [TabsModule, AdminDistrictsComponent, AdminRolesComponent],
  templateUrl: './admin.component.html',
  styleUrl: './admin.component.css',
})
export class AdminComponent {}
