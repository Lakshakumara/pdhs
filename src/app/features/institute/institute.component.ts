import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  FormGroup,
  Validators,
  ReactiveFormsModule,
  FormsModule,
} from '@angular/forms';
import { TableModule } from 'primeng/table';
import { DialogModule } from 'primeng/dialog';
import { SelectModule } from 'primeng/select';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { AutoComplete, AutoCompleteCompleteEvent } from 'primeng/autocomplete';
import { forkJoin, finalize } from 'rxjs';
import { QueryService } from '../../core/services/query.service';
import { UpsertService } from '../../core/services/upsert.service';
import { UserFacadeService } from '../../core/services/user-facade.service';
import { HasPermissionDirective } from '../../core/directives/permission-directive';
import { Permission } from '../../core/constants/permissions';
import { District, Institution, Station } from '../../core/models/biomed.interface';

@Component({
  selector: 'app-institution',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    FormsModule,
    TableModule,
    DialogModule,
    SelectModule,
    ButtonModule,
    InputTextModule,
    AutoComplete,
    HasPermissionDirective,
  ],
  templateUrl: './institute.component.html',
})
export class InstituteComponent implements OnInit {
  readonly permission = Permission;

  // ── Scope (PDHS = all districts, RDHS = own district, INSTITUTE = own row) ──
  readonly scopeType = computed(() => this.userFacade.activeRole()?.scopeType);
  /** district filter chips + district form field are PDHS-only */
  readonly isProvinceScope = computed(() => this.scopeType() === 'PDHS');
  readonly isRdhsScope = computed(() => this.scopeType() === 'RDHS');

  // App Signals
  institutions = signal<Institution[]>([]);
  districts = signal<District[]>([]);
  totalRecords = signal<number>(0);
  isLoading = signal<boolean>(false);
  isDialogVisible = signal<boolean>(false);
  isNewMode = signal<boolean>(true);
  editingId = signal<string | null>(null);

  // Filter Signals
  searchTerm = signal<string>('');
  selectedDistrictId = signal<string | null>(null);
  selectedType = signal<string | null>(null);

  // Facility types — fetched from the DB (distinct institution.type, scope-filtered)
  institutionTypes = signal<{ label: string; value: string }[]>([]);
  typeSuggestions = signal<string[]>([]);

  institutionForm: FormGroup;
  first = 0;
  rows = 10;

  constructor(
    private fb: FormBuilder,
    private queryService: QueryService,
    private upsertService: UpsertService,
    private userFacade: UserFacadeService,
  ) {
    this.institutionForm = this.fb.group({
      name: ['', [Validators.required, Validators.minLength(3)]],
      type: ['', Validators.required],
      districtId: [''],
      email: ['', [Validators.email]],
      tp: ['', [Validators.pattern(/^[+]?[\d\s-]{7,20}$/)]],
      active: [true],
    });
  }

  ngOnInit() {
    this.loadMetadataAndGrid();
  }

  loadMetadataAndGrid() {
    this.isLoading.set(true);
    const page = Math.floor(this.first / this.rows) + 1;

    forkJoin({
      districts: this.queryService.getDistricts(),
      types: this.queryService.getInstituteTypes(),
      grid: this.queryService.getInstitute(
        page,
        this.rows,
        this.searchTerm() || undefined,
        this.selectedDistrictId() || undefined,
        this.selectedType() || undefined,
      ),
    })
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: ({ districts, types, grid }) => {
          this.districts.set(districts);
          this.institutionTypes.set(types.map((t) => ({ label: t, value: t })));
          this.institutions.set(grid.items);
          this.totalRecords.set(grid.total);
        },
        error: () => {},
      });
  }

  loadGridPage() {
    this.isLoading.set(true);
    const page = Math.floor(this.first / this.rows) + 1;

    this.queryService
      .getInstitute(
        page,
        this.rows,
        this.searchTerm() || undefined,
        this.selectedDistrictId() || undefined,
        this.selectedType() || undefined,
      )
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (res) => {
          this.institutions.set(res.items);
          this.totalRecords.set(res.total);
        },
        error: () => {},
      });
  }

  onSearchInput(value: string) {
    this.searchTerm.set(value);
    this.first = 0;
    this.loadGridPage();
  }

  filterByDistrict(id: string | null) {
    this.selectedDistrictId.set(id);
    this.first = 0;
    this.loadGridPage();
  }

  filterByType(type: string | null) {
    this.selectedType.set(type);
    this.first = 0;
    this.loadGridPage();
  }

  /** Autocomplete suggestions for the facility-type form field (DB catalog + free text for new types). */
  filterTypeSuggestions(event: AutoCompleteCompleteEvent) {
    const query = event.query.toLowerCase();
    this.typeSuggestions.set(
      this.institutionTypes()
        .map((t) => t.value)
        .filter((v) => v.toLowerCase().includes(query)),
    );
  }

  clearFilters() {
    this.searchTerm.set('');
    this.selectedDistrictId.set(null);
    this.selectedType.set(null);
    this.first = 0;
    this.loadGridPage();
  }

  onPageChange(event: any) {
    this.first = event.first;
    this.rows = event.rows;
    this.loadGridPage();
  }

  openCreate() {
    this.isNewMode.set(true);
    this.editingId.set(null);
    this.institutionForm.reset({
      name: '',
      type: '',
      districtId: '',
      email: '',
      tp: '',
      active: true,
    });
    this.isDialogVisible.set(true);
  }

  openEdit(row: Institution) {
    this.isNewMode.set(false);
    this.editingId.set(row.id);
    this.institutionForm.patchValue({
      name: row.name,
      type: row.type,
      districtId: row.districtId || '',
      email: row.email || '',
      tp: row.tp || '',
      active: row.active ?? true,
    });
    this.isDialogVisible.set(true);
  }

  save() {
    if (this.institutionForm.invalid) {
      this.institutionForm.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    const formVal = this.institutionForm.value;
    const payload: Partial<Institution> = {
      name: formVal.name?.trim(),
      type: formVal.type?.trim(),
      districtId: formVal.districtId ? formVal.districtId : undefined,
      email: formVal.email?.trim() || undefined,
      tp: formVal.tp?.trim() || undefined,
      active: formVal.active ?? true,
    };

    const request$ = this.isNewMode()
      ? this.upsertService.createInstitution(payload)
      : this.upsertService.updateInstitution(this.editingId()!, payload);

    request$.pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: () => {
        this.isDialogVisible.set(false);
        // full reload so a newly-typed facility type shows up in chips/suggestions
        this.loadMetadataAndGrid();
      },
      error: () => {},
    });
  }

  deleteInstitution(inst: Institution) {
    if (!confirm(`Are you sure you want to deactivate/delete institution "${inst.name}"?`)) {
      return;
    }

    this.isLoading.set(true);
    this.upsertService
      .deleteInstitution(inst.id)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: () => {
          this.loadGridPage();
        },
        error: () => {},
      });
  }

  // ── Stations (Ward 1, OPD, Skin Clinic, …) ────────────────────────
  isStationsVisible = signal<boolean>(false);
  stationsInstitute = signal<Institution | null>(null);
  stations = signal<Station[]>([]);
  isStationsLoading = signal<boolean>(false);
  isStationSaving = signal<boolean>(false);
  stationName = signal<string>('');
  editingStationId = signal<string | null>(null);

  get canSaveStation(): boolean {
    return this.stationName().trim().length >= 2 && !this.isStationSaving();
  }

  openStations(row: Institution) {
    this.stationsInstitute.set(row);
    this.stationName.set('');
    this.editingStationId.set(null);
    this.isStationsVisible.set(true);
    this.loadStations(row.id);
  }

  loadStations(institutionId: string) {
    this.isStationsLoading.set(true);
    this.queryService
      .getStations(institutionId)
      .pipe(finalize(() => this.isStationsLoading.set(false)))
      .subscribe({
        next: (res) => this.stations.set(res.items),
        error: () => {},
      });
  }

  editStation(station: Station) {
    this.editingStationId.set(station.id);
    this.stationName.set(station.name);
  }

  cancelStationEdit() {
    this.editingStationId.set(null);
    this.stationName.set('');
  }

  saveStation() {
    const name = this.stationName().trim();
    if (name.length < 2 || this.isStationSaving()) return;

    const institute = this.stationsInstitute();
    if (!institute) return;

    this.isStationSaving.set(true);
    const request$ = this.editingStationId()
      ? this.upsertService.updateStation(this.editingStationId()!, { name })
      : this.upsertService.createStation({ institutionId: institute.id, name });

    request$.pipe(finalize(() => this.isStationSaving.set(false))).subscribe({
      next: () => {
        this.cancelStationEdit();
        this.loadStations(institute.id);
      },
      error: () => {},
    });
  }

  deleteStation(station: Station) {
    const institute = this.stationsInstitute();
    if (!institute) return;

    if (
      !confirm(
        `Are you sure you want to remove station "${station.name}" from "${institute.name}"?`,
      )
    ) {
      return;
    }

    this.isStationsLoading.set(true);
    this.upsertService
      .deleteStation(station.id)
      .pipe(finalize(() => this.isStationsLoading.set(false)))
      .subscribe({
        next: () => {
          if (this.editingStationId() === station.id) this.cancelStationEdit();
          this.loadStations(institute.id);
        },
        error: () => {},
      });
  }
}
