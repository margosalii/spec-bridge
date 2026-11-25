import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SpecBridgeApiService } from '../../services/specbridge-api.service';

@Component({
  selector: 'app-experiments',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-5">
      <div class="bg-white border border-zinc-200 rounded-xl p-5 space-y-4 shadow-2xs">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 class="text-sm font-semibold text-zinc-900">Пакетне тестування та оцінка точності</h2>
            <p class="text-xs text-zinc-500 mt-0.5">
              Завантажте JSON-набір користувацьких історій (наприклад, <code class="font-mono bg-zinc-100 px-1 rounded">experiment-dataset.json</code>) для розрахунку метрик виявлення розбіжностей.
            </p>
          </div>

          <div class="flex items-center gap-3">
            <input type="file" accept=".json" (change)="onDatasetFile($event)"
              class="text-xs text-zinc-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-zinc-300 file:text-xs file:font-medium file:bg-zinc-50 file:text-zinc-800 hover:file:bg-zinc-100 cursor-pointer" />

            <div class="flex items-center gap-1.5 bg-zinc-50 px-3 py-1.5 rounded-lg border border-zinc-200 text-xs">
              <span class="text-zinc-600">Повторів Z3:</span>
              <input type="number" [min]="1" [max]="10" [(ngModel)]="runs"
                class="w-12 bg-white border border-zinc-300 rounded px-1.5 py-0.5 text-zinc-900 text-center" />
            </div>

            <button
              type="button"
              (click)="runExperiment()"
              [disabled]="running || !datasetJson.trim()"
              class="bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white px-4 py-2 rounded-lg text-xs font-medium transition">
              {{ running ? 'Виконується перевірка...' : 'Запустити тестування' }}
            </button>

            <button
              type="button"
              *ngIf="report"
              (click)="exportCsv()"
              class="bg-white hover:bg-zinc-50 text-zinc-800 border border-zinc-300 px-3.5 py-2 rounded-lg text-xs font-medium transition">
              Зберегти CSV
            </button>
          </div>
        </div>

        <textarea
          rows="5"
          [(ngModel)]="datasetJson"
          placeholder='[{"code":"EXP-01","title":"...","customerStatement":"...","developerConstraint":"...","expectedConflict":true}]'
          class="w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] p-3 text-xs font-mono text-zinc-800 focus:border-[#0F766E] focus:outline-none"></textarea>

        <div *ngIf="errorMsg" class="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
          {{ errorMsg }}
        </div>
      </div>

      <ng-container *ngIf="report">
        <div class="grid grid-cols-5 gap-4">
          <div class="bg-white border border-zinc-200 rounded-xl p-4 shadow-2xs">
            <div class="text-xs text-zinc-500">Повнота (Recall / DDR)</div>
            <div class="text-2xl font-bold text-[#0F766E] mt-1">{{ report.discrepancyDetectionRate }}%</div>
          </div>
          <div class="bg-white border border-zinc-200 rounded-xl p-4 shadow-2xs">
            <div class="text-xs text-zinc-500">Точність / F1-міра</div>
            <div class="text-2xl font-bold text-zinc-900 mt-1">{{ report.precision }}% / {{ report.f1Score }}%</div>
          </div>
          <div class="bg-white border border-zinc-200 rounded-xl p-4 shadow-2xs">
            <div class="text-xs text-zinc-500">Хибні спрацювання (FPR)</div>
            <div class="text-2xl font-bold text-rose-700 mt-1">{{ report.falsePositiveRate }}%</div>
          </div>
          <div class="bg-white border border-zinc-200 rounded-xl p-4 shadow-2xs">
            <div class="text-xs text-zinc-500">Середній час (LLM / Z3)</div>
            <div class="text-xl font-bold text-zinc-800 mt-1.5 font-mono">{{ report.avgLlmLatencyMs }} / {{ report.avgZ3LatencyMs }} мс</div>
          </div>
          <div class="bg-white border border-zinc-200 rounded-xl p-4 shadow-2xs">
            <div class="text-xs text-zinc-500">TP / FP / TN / FN</div>
            <div class="text-xl font-mono font-bold text-amber-800 mt-1.5">
              {{ report.truePositives }} / {{ report.falsePositives }} / {{ report.trueNegatives }} / {{ report.falseNegatives }}
            </div>
          </div>
        </div>

        <div class="bg-white border border-zinc-200 rounded-xl overflow-hidden shadow-2xs">
          <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr class="bg-zinc-50 border-b border-zinc-200 text-zinc-600">
                <th class="p-3 font-semibold">Код</th>
                <th class="p-3 font-semibold">Користувацька історія</th>
                <th class="p-3 font-semibold">Очікувано / Результат Z3</th>
                <th class="p-3 font-semibold">Предикати (Замовник vs Розробник)</th>
                <th class="p-3 font-semibold">Абдукована передумова</th>
                <th class="p-3 font-semibold text-center">Відтворюваність</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-zinc-200">
              <tr *ngFor="let item of report.items" class="hover:bg-zinc-50/70">
                <td class="p-3 font-mono font-semibold text-zinc-800">{{ item.code }}</td>
                <td class="p-3 text-zinc-800 font-medium">{{ item.title }}</td>
                <td class="p-3 font-mono">
                  <span [ngClass]="item.expectedConflict === item.detectedConflict ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'">
                    {{ item.expectedConflict ? 'CONFLICT' : 'OK' }} / {{ item.detectedConflict ? 'UNSAT' : 'SAT' }}
                  </span>
                </td>
                <td class="p-3 font-mono text-[11px] space-y-1">
                  <div class="text-amber-800">C: {{ item.custFol }}</div>
                  <div class="text-[#0F766E]">D: {{ item.devFol }}</div>
                </td>
                <td class="p-3 text-[11px] text-zinc-600 max-w-xs">{{ item.abducedDelta || '—' }}</td>
                <td class="p-3 text-center font-mono text-zinc-700">
                  {{ item.reproducibilityPercent }}% <span class="text-zinc-400">({{ item.proofHash }})</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </ng-container>
    </div>
  `
})
export class ExperimentsComponent {
  private readonly api = inject(SpecBridgeApiService);

  datasetJson = '';
  runs = 3;
  running = false;
  report: any = null;
  errorMsg = '';

  onDatasetFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;
    const reader = new FileReader();
    reader.onload = () => {
      this.datasetJson = String(reader.result || '');
    };
    reader.readAsText(input.files[0]);
  }

  runExperiment(): void {
    this.running = true;
    this.errorMsg = '';
    try {
      const parsed = JSON.parse(this.datasetJson);
      this.api.runBatchExperiment(parsed, this.runs).subscribe({
        next: (res) => {
          this.running = false;
          this.report = res;
        },
        error: (err) => {
          this.running = false;
          this.errorMsg = err?.error?.message || 'Помилка виконання експерименту. Перевірте налаштування Gemini API.';
        }
      });
    } catch {
      this.running = false;
      this.errorMsg = 'Некоректний JSON-формат файлу.';
    }
  }

  exportCsv(): void {
    if (!this.report?.items) return;
    const headers = ['Code', 'Title', 'ExpectedConflict', 'DetectedConflict', 'CustomerFOL', 'DeveloperFOL', 'AbducedDelta', 'Z3LatencyMs', 'ProofHash'];
    const rows = this.report.items.map((i: any) => [
      i.code,
      `"${i.title}"`,
      i.expectedConflict,
      i.detectedConflict,
      `"${i.custFol}"`,
      `"${i.devFol}"`,
      `"${i.abducedDelta}"`,
      i.z3LatencyMs,
      i.proofHash
    ]);
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r: any[]) => r.join(','))].join('\n');
    const a = document.createElement('a');
    a.href = encodeURI(csv);
    a.download = 'specbridge_evaluation_report.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}
