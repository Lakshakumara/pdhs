import { Component, effect, OnInit, signal } from '@angular/core';
import { UserFacadeService } from '../../core/services/user-facade.service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  Institution,
  EquipmentCategory,
  Equipment,
  EquipmentSpareParts,
  Station,
  Supplier,
} from '../../core/models/biomed.interface';
import { QueryService } from '../../core/services/query.service';
import { PermissionService } from '../../core/auth/permission.service';
import { NotificationService } from '../../core/services/notification.service';
import { UpsertService } from '../../core/services/upsert.service';
import { HasPermissionDirective } from '../../core/directives/permission-directive';
import { RepairHistoryComponent } from './repair-history/repair-history.component';

import { TableModule, TableLazyLoadEvent } from 'primeng/table';
import { DialogModule } from 'primeng/dialog';
import { TagModule } from 'primeng/tag';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { TextareaModule } from 'primeng/textarea';
import { InputNumberModule } from 'primeng/inputnumber';
import { CheckboxModule } from 'primeng/checkbox';
import { ToolbarModule } from 'primeng/toolbar';
import { Skeleton } from 'primeng/skeleton';
import { DatePickerModule } from 'primeng/datepicker';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { TooltipModule } from 'primeng/tooltip';
import { AutoComplete } from 'primeng/autocomplete';
import { Permission } from '../../core/constants/permissions';

@Component({
  selector: 'app-equipment',
  imports: [
    CommonModule,
    FormsModule,
    HasPermissionDirective,
    RepairHistoryComponent,
    TableModule,
    DialogModule,
    TagModule,
    ButtonModule,
    InputTextModule,
    SelectModule,
    IconFieldModule,
    InputIconModule,
    TextareaModule,
    InputNumberModule,
    CheckboxModule,
    ToolbarModule,
    Skeleton,
    DatePickerModule,
    ToggleSwitchModule,
    TooltipModule,
    AutoComplete,
  ],
  templateUrl: './equipment.component.html',
  styleUrl: './equipment.component.css',
})
export class EquipmentComponent implements OnInit {
  readonly Permission = Permission;
  readonly institutions = signal<Institution[]>([]);
  readonly suppliers = signal<Supplier[]>([]);
  readonly equipmentTypes = signal<string[]>([]);
  readonly equipmentTypeSuggestions = signal<string[]>([]);

  // Filter properties bound to the table's header filter row
  public searchTerm = '';
  public selectedCategory = '';
  public selectedStatus = '';
  public selectedInstitutionId = '';
  public selectedSupplierId = '';

  // Pagination / lazy-load state (driven by p-table)
  readonly total = signal(0);
  readonly currentPage = signal(1);
  readonly pageSize = signal(10);
  readonly loading = signal(true);

  readonly equipments = signal<Equipment[]>([]);

  public readonly categoryOptions = [
    { label: 'Diagnostic', value: 'Diagnostic' },
    { label: 'Therapeutic', value: 'Therapeutic' },
    { label: 'Life Support', value: 'Life Support' },
    { label: 'Laboratory', value: 'Laboratory' },
    { label: 'Radiology', value: 'Radiology' },
    { label: 'General Medical', value: 'General Medical' },
    { label: 'Other', value: 'Other' },
  ];

  public readonly statusOptions = [
    { label: 'PDHS Store', value: 'PDHS Store' },
    { label: 'In Transit', value: 'In Transit' },
    { label: 'Assigned to Unit', value: 'Assigned' },
  ];

  // Modal displays
  public showDetailModal = false;
  public showAddModal = false;
  public showAssignModal = false;

  // Repair History Panel
  public showRepairHistoryPanel = false;
  public repairHistoryEq: Equipment | null = null;

  // Selected Item details
  public selectedEq: Equipment | null = null;

  // New Equipment Form State
  public newEqName = '';
  public newEqDesc = '';
  public newEqCat: EquipmentCategory = 'General Medical';
  public newEqType = '';
  public newEqMan = '';
  public newEqCountry = '';
  // supplierId bound to the form dropdown; newEqSupplier kept for display/fallback
  public selectedFormSupplierId: string | null = null;
  public newEqTender = '';
  public newEqPO = '';
  public newEqInvoice = '';
  public newEqModel = '';
  public newEqSerial = '';
  public newEqBatch = '';
  public newEqQty = 1;
  public newEqMfgDate: Date | null = null;
  public newEqReceiptDate: Date | null = null;
  public newEqWarranty = 12;
  // Spare parts adding buffer
  public partsBuffer: Omit<EquipmentSpareParts, 'id'>[] = [];
  public tempPartName = '';
  public tempPartNumber = '';
  public tempPartSerialNumber = '';
  public tempPartType: 'Serialized' | 'Consumable' | 'Minor/Non-tracked' = 'Serialized';

  // Service Plan State
  public includeServicePlan = false;
  public spRef = '';
  public spExpiry: string | null = null;
  public spFreeServices = 0;
  public spServicePerAnnum = 0;
  public spServiceCosts = [0, 0, 0, 0, 0];
  public spLabourCosts = [0, 0, 0, 0, 0];
  public spTransportCosts = [0, 0, 0, 0, 0];
  public spOtherCosts = [0, 0, 0, 0, 0];
  public spSparePartsCosts = [0, 0, 0, 0, 0];

  // Spare Parts Cost adding buffer
  public sparePartsCostsBuffer: any[] = [];
  public tempSparePartName = '';
  public tempSparePartCosts = [0, 0, 0, 0, 0];

  // Assignment Form State
  public assignEqId = '';
  public assignDestInstId = '';
  public assignDestInstitution: Institution | null = null;
  readonly institutionSuggestions = signal<Institution[]>([]);

  // Stations (Ward 1, OPD, …) of the destination / selected institution
  readonly stations = signal<Station[]>([]);
  public assignStationId: string | null = null;

  // Set-station dialog (change where an already-assigned device sits)
  public showSetStationModal = false;
  public setStationEq: Equipment | null = null;
  public setStationId: string | null = null;

  // Edit mode
  public isEditMode = false;
  public editingEquipmentId: string | null = null;

  constructor(
    public permission: PermissionService,
    public userApi: UserFacadeService,
    public queryService: QueryService,
    private upsertService: UpsertService,
    private notify: NotificationService,
  ) {
    effect(() => {
      this.getInstitute();
    });
  }

  ngOnInit(): void {
    this.loadSuppliers();
    this.loadEquipmentTypes();
  }

  loadEquipmentTypes() {
    this.queryService.getEquipmentTypes().subscribe((types) => {
      this.equipmentTypes.set(types);
      this.equipmentTypeSuggestions.set(types);
    });
  }

  public filterEquipmentTypes(event: { query: string }) {
    const q = event.query?.trim().toLowerCase() ?? '';
    const list = this.equipmentTypes();
    if (!q) {
      this.equipmentTypeSuggestions.set([...list]);
      return;
    }
    this.equipmentTypeSuggestions.set(list.filter((t) => t.toLowerCase().includes(q)));
  }

  loadSuppliers() {
    this.queryService.getSuppliers(1, 200).subscribe((result) => {
      this.suppliers.set(result.items);
    });
  }

  getInstitute() {
    if (this.userApi.currentSession() == null) {
      return;
    }
    this.queryService.getInstitute(1, 100).subscribe((result) => {
      this.institutions.set(result.items);
    });
  }

  // Server-side institution search for the assign dialog's p-autocomplete.
  // Avoids ever loading the full ~2000-row institution table into the DOM.
  // Excludes PDHS/RDHS offices since equipment is assigned to hospitals/clinics, not provincial offices.
  public searchInstitutions(event: { query: string }) {
    this.queryService.getInstitute(1, 20, event.query).subscribe((result) => {
      const assignable = result.items.filter(
        (i) => i.type !== 'PDHS Office' && i.type !== 'RDHS Office',
      );
      this.institutionSuggestions.set(assignable);
    });
  }

  // ---------------------------------------------------------------------
  // p-table lazy load: ONE handler drives pagination + sorting + filtering
  // ---------------------------------------------------------------------
  public onLazyLoad(event: TableLazyLoadEvent) {
    if (this.userApi.currentSession() == null) return;

    this.loading.set(true);

    const rows = event.rows ?? this.pageSize();
    const first = event.first ?? 0;
    const page = Math.floor(first / rows) + 1;

    this.currentPage.set(page);
    this.pageSize.set(rows);

    this.queryService
      .getEquipment(
        page,
        rows,
        this.searchTerm,
        this.selectedCategory,
        this.selectedStatus,
        this.selectedInstitutionId,
        this.selectedSupplierId || undefined,
      )
      .subscribe({
        next: (result) => {
          this.equipments.set(result.items);
          this.total.set(result.total);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  // Called from the header filter inputs (search box, category/institution/status dropdowns)
  public onFilterChange() {
    this.currentPage.set(1);
    this.onLazyLoad({ first: 0, rows: this.pageSize() });
  }

  // Kept for callers that just want a hard refresh of the current page
  public getEquipment() {
    this.onLazyLoad({ first: (this.currentPage() - 1) * this.pageSize(), rows: this.pageSize() });
  }

  // Details Modal
  public openDetails(eq: Equipment) {
    this.selectedEq = eq;
    this.showDetailModal = true;
  }

  public closeDetails() {
    this.showDetailModal = false;
    this.selectedEq = null;
  }

  // Assign Modal
  public openAssignModal(eq: Equipment) {
    this.assignEqId = eq.id;
    this.selectedEq = eq;
    this.assignDestInstId = '';
    this.assignDestInstitution = null;
    this.assignStationId = null;
    this.institutionSuggestions.set([]);
    this.stations.set([]);
    this.showAssignModal = true;
  }

  public closeAssignModal() {
    this.showAssignModal = false;
    this.selectedEq = null;
    this.assignDestInstitution = null;
    this.assignStationId = null;
    this.stations.set([]);
  }

  /** Load the stations of an institute (for the assign / set-station selects). */
  public loadStations(institutionId?: string | null) {
    if (!institutionId) {
      this.stations.set([]);
      return;
    }
    this.queryService.getStations(institutionId).subscribe({
      next: (res) => this.stations.set(res.items),
      error: () => this.stations.set([]),
    });
  }

  public onAssignInstitutionSelect(event: { value: Institution }) {
    const inst = event?.value;
    this.assignDestInstitution = inst;
    this.assignStationId = null;
    this.loadStations(inst?.id);
  }

  public onAssignInstitutionClear() {
    this.assignDestInstitution = null;
    this.assignStationId = null;
    this.stations.set([]);
  }

  public submitAssignment() {
    if (!this.assignDestInstitution) {
      this.notify.warn('Please select a destination institution.');
      return;
    }
    if (!this.assignStationId) {
      this.notify.warn('Please select the station where the equipment will be installed.');
      return;
    }

    const inst = this.assignDestInstitution;

    this.upsertService
      .assignEquipment(this.assignEqId, inst.id, 'Institution', 1, inst.name, this.assignStationId)
      .subscribe({
        next: () => {
          this.getEquipment();
          this.showAssignModal = false;
          this.selectedEq = null;
          this.assignDestInstitution = null;
          this.assignStationId = null;
          this.stations.set([]);
          this.notify.success('Equipment Assigned to', inst.name);
        },
        error: () => {},
      });
  }

  // ── Set / change / clear the station of assigned equipment ─────────
  public openSetStationModal(eq: Equipment) {
    this.setStationEq = eq;
    this.setStationId = eq.station?.id ?? null;
    this.showSetStationModal = true;
    this.loadStations(eq.assignedInstitutionId);
  }

  public closeSetStationModal() {
    this.showSetStationModal = false;
    this.setStationEq = null;
    this.setStationId = null;
    this.stations.set([]);
  }

  public saveStationChoice() {
    const eq = this.setStationEq;
    if (!eq) return;

    this.upsertService.setEquipmentStation(eq.id, this.setStationId || null).subscribe({
      next: (updated) => {
        this.equipments.update((list) =>
          list.map((e) =>
            e.id === updated.id
              ? { ...e, station: updated.station, stationId: updated.stationId }
              : e,
          ),
        );
        this.notify.success('Station updated', updated.station?.name ?? 'Station cleared');
        this.closeSetStationModal();
      },
      error: () => {},
    });
  }

  // Register New Asset Modal
  public openAddModal() {
    this.isEditMode = false;
    this.editingEquipmentId = null;

    this.showAddModal = true;
    this.partsBuffer = [];
    this.resetAddForm();
    this.loadEquipmentTypes();
  }

  public closeAddModal() {
    this.showAddModal = false;
    this.isEditMode = false;
    this.editingEquipmentId = null;
  }

  public addPartsToBuffer() {
    if (!this.tempPartName.trim() || !this.tempPartNumber.trim()) return;
    this.partsBuffer.push({
      name: this.tempPartName,
      description: 'Part of parent assembly',
      partNumber: this.tempPartNumber,
      serialNumber: this.tempPartSerialNumber || undefined,
      quantity: 1,
      sparePartType: this.tempPartType,
    });
    this.tempPartName = '';
    this.tempPartNumber = '';
    this.tempPartSerialNumber = '';
    this.tempPartType = 'Serialized';
  }

  public removesparePartFromBuffer(idx: number) {
    this.partsBuffer.splice(idx, 1);
  }

  public addSparePartCostToBuffer() {
    if (!this.tempSparePartName.trim()) return;
    this.sparePartsCostsBuffer.push({
      name: this.tempSparePartName.trim(),
      year1: this.tempSparePartCosts[0] || 0,
      year2: this.tempSparePartCosts[1] || 0,
      year3: this.tempSparePartCosts[2] || 0,
      year4: this.tempSparePartCosts[3] || 0,
      year5: this.tempSparePartCosts[4] || 0,
    });
    this.tempSparePartName = '';
    this.tempSparePartCosts = [0, 0, 0, 0, 0];
  }

  public removeSparePartCostFromBuffer(idx: number) {
    this.sparePartsCostsBuffer.splice(idx, 1);
  }

  public saveEquipment() {
    if (!this.newEqName.trim() || !this.newEqSerial.trim() || !this.newEqModel.trim()) {
      this.notify.warn('Required Fields are missing ', 'Name, Model, and Serial Number.');
      return;
    }

    const parts: EquipmentSpareParts[] = this.partsBuffer.map((c, i) => ({
      ...c,
      id: `eqc_${Date.now()}_${i}`,
    }));

    const selectedSupplier = this.suppliers().find((s) => s.id === this.selectedFormSupplierId);

    const eqData: Omit<Equipment, 'id'> = {
      invoiceNumber: this.newEqInvoice,
      name: this.newEqName,
      description: this.newEqDesc,
      category: this.newEqCat,
      type: this.newEqType.trim() || null,
      manufacturer: this.newEqMan,
      countryOfOrigin: this.newEqCountry,
      supplierId: this.selectedFormSupplierId ?? undefined,
      supplierName: selectedSupplier?.name ?? '',
      tenderNumber: this.newEqTender,
      purchaseOrderNumber: this.newEqPO,
      modelNumber: this.newEqModel,
      serialNumber: this.newEqSerial,
      batchNumber: this.newEqBatch,
      quantityReceived: this.newEqQty,
      dateOfManufacture: this.newEqMfgDate || null,
      dateOfReceipt: this.newEqReceiptDate || null,
      warrantyPeriodMonths: this.newEqWarranty,
      spareParts: parts,
      status: 'PDHS Store',
    };

    if (this.includeServicePlan) {
      const yearObj = (arr: number[]) => {
        return { year1: arr[0], year2: arr[1], year3: arr[2], year4: arr[3], year5: arr[4] };
      };
      eqData.servicePlan = {
        id: `sp_${Date.now()}`,
        agreementReference: this.spRef,
        expiryDate: this.spExpiry || undefined,
        noOfFreeService: this.spFreeServices,
        servicePerAnnum: this.spServicePerAnnum,
        serviceCosts: yearObj(this.spServiceCosts),
        labourCosts: yearObj(this.spLabourCosts),
        transportCosts: yearObj(this.spTransportCosts),
        otherCosts: yearObj(this.spOtherCosts),
        sparePartsCosts: this.sparePartsCostsBuffer,
      };
    }

    if (this.isEditMode) {
      const eq = {
        id: this.editingEquipmentId ?? '',
        ...eqData,
      };

      this.upsertService.updateEquipment(eq).subscribe({
        next: (result) => {
          this.getEquipment();
          this.loadEquipmentTypes();
          this.showAddModal = false;
          this.isEditMode = false;
          this.editingEquipmentId = null;
          this.notify.success('Equipment Updated', result.name);
        },
        error: () => {},
      });
    } else {
      this.upsertService.upsertEquipment(eqData).subscribe({
        next: (result) => {
          this.getEquipment();
          this.loadEquipmentTypes();
          this.showAddModal = false;
          this.notify.success('Equipment saved', result.name);
        },
        error: () => {},
      });
    }
  }

  private resetAddForm() {
    this.newEqInvoice = '';
    this.newEqName = '';
    this.newEqDesc = '';
    this.newEqCat = 'General Medical';
    this.newEqType = '';
    this.newEqMan = '';
    this.newEqCountry = '';
    this.selectedFormSupplierId = null;
    this.newEqTender = '';
    this.newEqPO = '';
    this.newEqModel = '';
    this.newEqSerial = '';
    this.newEqBatch = '';
    this.newEqQty = 1;
    this.newEqMfgDate = null;
    this.newEqReceiptDate = null;
    this.newEqWarranty = 12;
    this.tempPartName = '';
    this.tempPartNumber = '';
    this.tempPartSerialNumber = '';
    this.tempPartType = 'Serialized';
    this.includeServicePlan = false;
    this.spRef = '';
    this.spExpiry = null;
    this.spFreeServices = 0;
    this.spServicePerAnnum = 0;
    this.spServiceCosts = [0, 0, 0, 0, 0];
    this.spLabourCosts = [0, 0, 0, 0, 0];
    this.spTransportCosts = [0, 0, 0, 0, 0];
    this.spOtherCosts = [0, 0, 0, 0, 0];
    this.spSparePartsCosts = [0, 0, 0, 0, 0];
    this.sparePartsCostsBuffer = [];
    this.tempSparePartName = '';
    this.tempSparePartCosts = [0, 0, 0, 0, 0];
  }

  public updateEquipment(eq: Equipment) {
    console.log('public updateEquipment(eq: Equipment)', eq);
    this.isEditMode = true;
    this.editingEquipmentId = eq.id;
    this.newEqInvoice = eq.invoiceNumber ?? '';
    this.newEqName = eq.name;
    this.newEqDesc = eq.description ?? '';
    this.newEqCat = eq.category;
    this.newEqType = eq.type ?? '';
    this.newEqMan = eq.manufacturer ?? '';
    this.newEqCountry = eq.countryOfOrigin ?? '';
    this.selectedFormSupplierId = eq.supplierId ?? null;
    this.newEqTender = eq.tenderNumber ?? '';
    this.newEqPO = eq.purchaseOrderNumber ?? '';

    this.newEqModel = eq.modelNumber ?? '';
    this.newEqSerial = eq.serialNumber ?? '';
    this.newEqBatch = eq.batchNumber ?? '';

    this.newEqQty = eq.quantityReceived ?? 1;
    this.newEqMfgDate = eq.dateOfManufacture ? new Date(eq.dateOfManufacture) : null;
    this.newEqReceiptDate = eq.dateOfReceipt ? new Date(eq.dateOfReceipt) : null;

    this.newEqWarranty = eq.warrantyPeriodMonths ?? 12;

    this.partsBuffer = [...(eq.spareParts ?? [])];

    if (eq.servicePlan) {
      this.includeServicePlan = true;

      this.spRef = eq.servicePlan.agreementReference ?? '';

      this.spExpiry = eq.servicePlan.expiryDate
        ? String(eq.servicePlan.expiryDate).substring(0, 10)
        : null;

      this.spFreeServices = eq.servicePlan.noOfFreeService ?? 0;
      this.spServicePerAnnum = eq.servicePlan.servicePerAnnum ?? 0;

      this.spServiceCosts = [
        eq.servicePlan.serviceCosts?.year1 ?? 0,
        eq.servicePlan.serviceCosts?.year2 ?? 0,
        eq.servicePlan.serviceCosts?.year3 ?? 0,
        eq.servicePlan.serviceCosts?.year4 ?? 0,
        eq.servicePlan.serviceCosts?.year5 ?? 0,
      ];

      this.spLabourCosts = [
        eq.servicePlan.labourCosts?.year1 ?? 0,
        eq.servicePlan.labourCosts?.year2 ?? 0,
        eq.servicePlan.labourCosts?.year3 ?? 0,
        eq.servicePlan.labourCosts?.year4 ?? 0,
        eq.servicePlan.labourCosts?.year5 ?? 0,
      ];

      this.spTransportCosts = [
        eq.servicePlan.transportCosts?.year1 ?? 0,
        eq.servicePlan.transportCosts?.year2 ?? 0,
        eq.servicePlan.transportCosts?.year3 ?? 0,
        eq.servicePlan.transportCosts?.year4 ?? 0,
        eq.servicePlan.transportCosts?.year5 ?? 0,
      ];

      this.spOtherCosts = [
        eq.servicePlan.otherCosts?.year1 ?? 0,
        eq.servicePlan.otherCosts?.year2 ?? 0,
        eq.servicePlan.otherCosts?.year3 ?? 0,
        eq.servicePlan.otherCosts?.year4 ?? 0,
        eq.servicePlan.otherCosts?.year5 ?? 0,
      ];

      this.sparePartsCostsBuffer = [...(eq.servicePlan.sparePartsCosts ?? [])];
    } else {
      this.includeServicePlan = false;
    }

    this.showAddModal = true;
    this.loadEquipmentTypes();
  }

  public disposeEquipment(eq: Equipment) {
    if (confirm(`Are you sure you want to dispose of ${eq.name}? This action is irreversible.`)) {
      alert('Dispose functionality to be implemented.');
    }
  }

  public viewRepairHistory(eq: Equipment) {
    this.repairHistoryEq = eq;
    this.showRepairHistoryPanel = true;
    console.log('repair history for', eq.name, eq.id);
  }

  public closeRepairHistory() {
    this.showRepairHistoryPanel = false;
    this.repairHistoryEq = null;
  }
}
