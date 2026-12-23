import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TableModule } from 'primeng/table';
import { DialogModule } from 'primeng/dialog';
import { SelectModule } from 'primeng/select';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { forkJoin, finalize } from 'rxjs';
import { QueryService } from '../../core/services/query.service';
import { UpsertService } from '../../core/services/upsert.service';
import { UserFacadeService } from '../../core/services/user-facade.service';
import { HasPermissionDirective } from '../../core/directives/permission-directive';
import { Permission } from '../../core/constants/permissions';
import { Institution, Station } from '../../core/models/biomed.interface';

/**
 * Standalone Stations activity — manage the sub-locations (Ward 1, OPD,
 * Skin Clinic, Theater, …) of every institute inside the caller's scope.
 *
 * Backend scoping:
 *  - INSTITUTE roles  → only their own institution's stations (institutionId
 *    is forced server-side, so the picker is hidden here)
 *  - RDHS / PDHS      → district-wide / all stations; picker is shown so
 *    create() can target a specific institute (required by the API)
 */
@Component({
  selector: 'app-stations',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TableModule,
    DialogModule,
    SelectModule,
    ButtonModule,
    InputTextModule,
    HasPermissionDirective,
  ],
  templateUrl: './stations.component.html',
})
export class StationsComponent implements OnInit {
  readonly permission = Permission;

  stations = signal<Station[]>([]);
  totalRecords = signal<number>(0);
  isLoading = signal<boolean>(false);

  first = 0;
  rows = 10;

  // Filters
  searchTerm = signal<string>('');
  selectedActive = signal<boolean | null>(null);

  // Dialog
  isDialogVisible = signal<boolean>(false);
  isNewMode = signal<boolean>(true);
  editingId = signal<string | null>(null);
  dialogName = signal<string>('');
  dialogActive = signal<boolean>(true);
  dialogInstitutionId = signal<string | null>(null);
  editingInstitutionName = signal<string>('');
  isSaving = signal<boolean>(false);
  institutions = signal<Institution[]>([]);

  /** INSTITUTE scope manages only its own stations → no picker needed */
  readonly isProvinceScope = computed(
    () => this.userFacade.activeRole()?.scopeType !== 'INSTITUTE',
  );

  get canSave(): boolean {
    if (this.isSaving() || this.dialogName().trim().length < 2) return false;
    if (!this.isNewMode() || !this.isProvinceScope()) return true;
    return !!this.dialogInstitutionId();
  }

  constructor(
    private queryService: QueryService,
    private upsertService: UpsertService,
    private userFacade: UserFacadeService,
  ) {}

  ngOnInit() {
    this.loadGrid();
  }

  loadGrid() {
    this.isLoading.set(true);
    const page = Math.floor(this.first / this.rows) + 1;
    const active = this.selectedActive();

    this.queryService
      .getStations(
        undefined,
        page,
        this.rows,
        this.searchTerm() || undefined,
        active === null ? undefined : active,
      )
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (res) => {
          this.stations.set(res.items);
          this.totalRecords.set(res.total);
        },
        error: () => {},
      });
  }

  onPageChange(event: any) {
    this.first = event.first;
    this.rows = event.rows;
    this.loadGrid();
  }

  onSearchInput(value: string) {
    this.searchTerm.set(value);
    this.first = 0;
    this.loadGrid();
  }

  filterByActive(value: boolean | null) {
    this.selectedActive.set(value);
    this.first = 0;
    this.loadGrid();
  }

  clearFilters() {
    this.searchTerm.set('');
    this.selectedActive.set(null);
    this.first = 0;
    this.loadGrid();
  }

  get hasActiveFilters(): boolean {
    return this.searchTerm() !== '' || this.selectedActive() !== null;
  }

  // ── Dialog ────────────────────────────────────────────────────────
  openCreate() {
    this.isNewMode.set(true);
    this.editingId.set(null);
    this.dialogName.set('');
    this.dialogActive.set(true);
    this.dialogInstitutionId.set(null);
    this.editingInstitutionName.set('');
    this.isDialogVisible.set(true);

    if (this.isProvinceScope() && this.institutions().length === 0) {
      this.queryService.getInstitute(1, 500).subscribe((res) => this.institutions.set(res.items));
    }
  }

  openEdit(row: Station) {
    this.isNewMode.set(false);
    this.editingId.set(row.id);
    this.dialogName.set(row.name);
    this.dialogActive.set(row.active);
    this.dialogInstitutionId.set(row.institutionId);
    this.editingInstitutionName.set(row.institution?.name ?? '');
    this.isDialogVisible.set(true);
  }

  save() {
    const name = this.dialogName().trim();
    if (name.length < 2 || this.isSaving()) return;
    if (this.isNewMode() && this.isProvinceScope() && !this.dialogInstitutionId()) {
      return;
    }

    this.isSaving.set(true);
    const request$ = this.isNewMode()
      ? this.upsertService.createStation({
          name,
          active: this.dialogActive(),
          institutionId: this.dialogInstitutionId() ?? undefined,
        })
      : this.upsertService.updateStation(this.editingId()!, {
          name,
          active: this.dialogActive(),
        });

    request$.pipe(finalize(() => this.isSaving.set(false))).subscribe({
      next: () => {
        this.isDialogVisible.set(false);
        this.loadGrid();
      },
      error: () => {},
    });
  }

  deleteStation(station: Station) {
    if (
      !confirm(
        `Remove station "${station.name}"${
          station._count?.equipment
            ? `? It has ${station._count.equipment} equipment linked and will be deactivated instead`
            : '?'
        }`,
      )
    ) {
      return;
    }

    this.isLoading.set(true);
    this.upsertService
      .deleteStation(station.id)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: () => {
          if (this.editingId() === station.id) this.isDialogVisible.set(false);
          this.loadGrid();
        },
        error: () => {},
      });
  }
}
