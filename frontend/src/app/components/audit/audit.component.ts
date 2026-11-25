import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuditRecord } from '../../models/specbridge.models';
import { SpecBridgeApiService } from '../../services/specbridge-api.service';

@Component({
  selector: 'app-audit',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="bg-white border border-zinc-200 rounded-xl p-5 space-y-4 shadow-2xs">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-sm font-semibold text-zinc-900">Журнал перевірок та трасування рішень</h2>
          <p class="text-xs text-zinc-500 mt-0.5">
            Хронологія семантичного розбору, верифікації OpenAPI та висновків SMT-солвера
          </p>
        </div>
        <button (click)="refresh()" class="text-xs bg-zinc-50 hover:bg-zinc-100 text-zinc-700 px-3 py-1.5 rounded-lg border border-zinc-200 font-medium transition">
          Оновити
        </button>
      </div>

      <div class="max-h-[72vh] overflow-y-auto border border-zinc-200 rounded-lg">
        <table class="w-full text-left border-collapse text-xs">
          <thead class="bg-zinc-50 text-zinc-600 border-b border-zinc-200 sticky top-0">
            <tr>
              <th class="p-3 font-semibold">Етап</th>
              <th class="p-3 font-semibold">Компонент</th>
              <th class="p-3 font-semibold">Вхідні дані</th>
              <th class="p-3 font-semibold">Результат</th>
              <th class="p-3 font-semibold text-center">Час</th>
              <th class="p-3 font-semibold">Контрольна сума</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-zinc-200">
            <tr *ngFor="let rec of records" class="hover:bg-zinc-50/70">
              <td class="p-3 font-mono text-[11px] font-medium text-[#0F766E]">{{ rec.pipelineStage }}</td>
              <td class="p-3 text-zinc-700">{{ rec.actor }}</td>
              <td class="p-3 text-zinc-500 max-w-xs truncate" [title]="rec.inputData">{{ rec.inputData }}</td>
              <td class="p-3 text-zinc-800 max-w-md truncate" [title]="rec.outputData">{{ rec.outputData }}</td>
              <td class="p-3 text-center font-mono text-zinc-700">{{ rec.latencyMs }} мс</td>
              <td class="p-3 font-mono text-[11px] text-zinc-400">{{ rec.sha256Hash }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  `
})
export class AuditComponent implements OnInit {
  private readonly api = inject(SpecBridgeApiService);
  records: AuditRecord[] = [];

  ngOnInit(): void {
    this.refresh();
  }

  refresh(): void {
    this.api.getAuditRecords().subscribe(r => this.records = r);
  }
}
