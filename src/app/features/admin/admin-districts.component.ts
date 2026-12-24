import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TableModule } from 'primeng/table';
import { DialogModule } from 'primeng/dialog';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { finalize } from 'rxjs';
import { QueryService } from '../../core/services/query.service';
import { UpsertService } from '../../core/services/upsert.service';
import { HasPermissionDirective } from '../../core/directives/permission-directive';
import { Permission } from '../../core/constants/permissions';
import { District } from '../../core/models/biomed.interface';

/**
 * Admin tab — Districts CRUD (system configuration).
 * Backend: GET/POST/PUT/DELETE /api/districts, gated by DISTRICT_* permissions
 * (PDHS admin roles only). Delete is blocked server-side while institutions are
 * still linked (409 → global error toast with the linked count).
 */
@Component({
  selector: 'app-admin-districts',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TableModule,
    DialogModule,
    ButtonModule,
    InputTextModule,
    HasPermissionDirective,
  ],
  templateUrl: './admin-districts.component.html',
})
export class AdminDistrictsComponent implements OnInit {
  readonly permission = Permission;

  districts = signal<District[]>([]);
  isLoading = signal(false);

  // Dialog
  isDialogVisible = signal(false);
  isNewMode = signal(true);
  editingId = signal<string | null>(null);
  dialogName = signal('');
  isSaving = signal(false);

  searchTerm = signal('');

  get filteredDistricts(): District[] {
    const term = this.searchTerm().trim().toLowerCase();
    const rows = this.districts();
    if (!term) return rows;
    return rows.filter((d) => d.name.toLowerCase().includes(term));
  }

  get canSave(): boolean {
    return !this.isSaving() && this.dialogName().trim().length >= 2;
  }

  constructor(
    private queryService: QueryService,
    private upsertService: UpsertService,
  ) {}

  ngOnInit() {
    this.load();
  }

  load() {
    this.isLoading.set(true);
    this.queryService
      .getDistricts()
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe((rows) => this.districts.set(rows));
  }

  onSearchInput(value: string) {
    this.searchTerm.set(value);
  }

  clearSearch() {
    this.searchTerm.set('');
  }

  openCreate() {
    this.isNewMode.set(true);
    this.editingId.set(null);
    this.dialogName.set('');
    this.isDialogVisible.set(true);
  }

  openEdit(district: District) {
    this.isNewMode.set(false);
    this.editingId.set(district.id);
    this.dialogName.set(district.name);
    this.isDialogVisible.set(true);
  }

  save() {
    if (!this.canSave) return;
    const name = this.dialogName().trim();
    this.isSaving.set(true);

    const request$ = this.isNewMode()
      ? this.upsertService.createDistrict({ name })
      : this.upsertService.updateDistrict(this.editingId()!, { name });

    request$.pipe(finalize(() => this.isSaving.set(false))).subscribe({
      next: () => {
        this.isDialogVisible.set(false);
        this.load();
      },
      // Global error interceptor already shows the toast (409 duplicate / 403).
      error: () => {},
    });
  }

  remove(district: District) {
    if (!confirm(`Are you sure you want to delete district "${district.name}"?`)) return;
    this.upsertService.deleteDistrict(district.id).subscribe({
      next: () => this.load(),
      // 409 (institutions still linked) → global error toast.
      error: () => {},
    });
  }
}
