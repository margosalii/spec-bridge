import { Component, EventEmitter, OnInit, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiSpecification, ContextBelief, GeminiConfig, JiraConfig } from '../../models/specbridge.models';
import { SpecBridgeApiService } from '../../services/specbridge-api.service';

@Component({
  selector: 'app-integrations',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="grid grid-cols-12 gap-5">
      <!-- Left: OpenAPI / Swagger Specification (api.yaml) -->
      <div class="col-span-6 bg-white border border-zinc-200 rounded-xl p-5 space-y-4 shadow-2xs">
        <div>
          <h2 class="text-sm font-semibold text-zinc-900">Специфікація API (OpenAPI / Swagger YAML)</h2>
          <p class="text-xs text-zinc-500 mt-0.5 leading-relaxed">
            Завантажте файл <code class="font-mono text-zinc-700 bg-zinc-100 px-1 rounded">api.yaml</code>. Система автоматично виділить ендпоінти, статуси та обмеження полів у модель розробника.
          </p>
        </div>

        <div class="p-4 rounded-xl bg-[#FAFAF9] border border-dashed border-zinc-300 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-medium text-zinc-700">Файл специфікації (.yaml / .json)</span>
            <input type="file" accept=".yaml,.yml,.json" (change)="onFileSelected($event)"
              class="text-xs text-zinc-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-zinc-300 file:text-xs file:font-medium file:bg-white file:text-zinc-800 hover:file:bg-zinc-50 cursor-pointer" />
          </div>

          <div class="text-[11px] text-zinc-500">Або вставте текст OpenAPI YAML напряму:</div>
          <textarea
            rows="6"
            [(ngModel)]="rawYamlInput"
            placeholder="openapi: 3.0.3&#10;info:&#10;  title: Order Service API&#10;  version: 1.0.0&#10;paths: ..."
            class="w-full rounded-lg border border-zinc-300 bg-white p-2.5 text-xs font-mono text-zinc-800 focus:border-[#0F766E] focus:outline-none"></textarea>

          <button
            type="button"
            (click)="uploadRawYaml()"
            [disabled]="uploadingYaml || !rawYamlInput.trim()"
            class="bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white px-4 py-2 rounded-lg text-xs font-medium transition">
            {{ uploadingYaml ? 'Обробка файлу...' : 'Імпортувати специфікацію' }}
          </button>

          <div *ngIf="specMessage" class="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
            {{ specMessage }}
          </div>
          <div *ngIf="specError" class="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {{ specError }}
          </div>
        </div>

        <div class="space-y-2">
          <div class="text-xs font-semibold text-zinc-700">Активні специфікації в системі ({{ specs.length }})</div>
          <div *ngFor="let sp of specs" class="p-3 rounded-lg bg-zinc-50 border border-zinc-200 text-xs flex items-center justify-between">
            <div>
              <span class="font-semibold text-zinc-900">{{ sp.title }}</span>
              <span class="ml-2 font-mono text-zinc-500">v{{ sp.version }}</span>
              <span class="block text-[11px] text-zinc-500 mt-0.5">Завантажив: {{ sp.uploadedBy }}</span>
            </div>
            <span class="px-2.5 py-1 rounded-md bg-teal-50 border border-teal-200 text-[#0F766E] font-mono text-[11px] font-medium">
              {{ sp.extractedConstraintsCount }} обмежень
            </span>
          </div>
        </div>

        <div *ngIf="lastExtractedBeliefs.length > 0" class="space-y-1.5 max-h-48 overflow-y-auto pt-2 border-t border-zinc-100">
          <div class="text-xs font-semibold text-zinc-700">Вилучені правила моделі розробника:</div>
          <div *ngFor="let b of lastExtractedBeliefs" class="p-2.5 rounded-lg bg-zinc-50 border border-zinc-200 text-[11px]">
            <code class="text-[#0F766E] block font-mono font-medium">{{ b.folExpression }}</code>
            <span class="text-zinc-600">{{ b.sourceText }}</span>
          </div>
        </div>
      </div>

      <!-- Right: Google Gemini & Jira Cloud -->
      <div class="col-span-6 space-y-5">
        <!-- Google Gemini -->
        <div class="bg-white border border-zinc-200 rounded-xl p-5 space-y-3.5 shadow-2xs">
          <div>
            <h2 class="text-sm font-semibold text-zinc-900">Мовна оболонка Google Gemini API</h2>
            <p class="text-xs text-zinc-500 mt-0.5">
              Використовується для перекладу текстових реплік у формальні предикати. Безкоштовний ключ доступний у Google AI Studio.
            </p>
          </div>

          <form (ngSubmit)="saveGemini()" class="space-y-3 text-xs">
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block font-medium text-zinc-700 mb-1">Gemini API Key</label>
                <input type="password" [(ngModel)]="geminiCfg.apiKey" name="gKey" placeholder="AIzaSy..."
                  class="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 font-mono focus:border-[#0F766E] focus:outline-none" />
              </div>
              <div>
                <label class="block font-medium text-zinc-700 mb-1">Модель</label>
                <select [(ngModel)]="geminiCfg.model" name="gModel"
                  class="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 font-mono focus:border-[#0F766E] focus:outline-none">
                  <option value="gemini-2.5-flash">gemini-2.5-flash</option>
                  <option value="gemini-2.0-flash">gemini-2.0-flash</option>
                  <option value="gemini-1.5-flash">gemini-1.5-flash</option>
                </select>
              </div>
            </div>

            <label class="flex items-center justify-between p-3 rounded-lg bg-zinc-50 border border-zinc-200 cursor-pointer">
              <span class="text-zinc-700">Маскувати конфіденційні дані (email, рахунки, назви компаній) перед запитом</span>
              <input type="checkbox" [(ngModel)]="geminiCfg.piiMasking" name="gPii" class="w-4 h-4 accent-[#0F766E]" />
            </label>

            <div class="flex items-center gap-3">
              <button type="submit" class="bg-[#0F766E] hover:bg-[#115E59] text-white px-4 py-2 rounded-lg font-medium transition">
                Зберегти налаштування
              </button>
              <span *ngIf="geminiSaved" class="text-emerald-700 font-medium text-xs">Налаштування збережено</span>
            </div>
          </form>
        </div>

        <!-- Jira Cloud REST API -->
        <div class="bg-white border border-zinc-200 rounded-xl p-5 space-y-3.5 shadow-2xs">
          <div>
            <h2 class="text-sm font-semibold text-zinc-900">Синхронізація з Jira Cloud</h2>
            <p class="text-xs text-zinc-500 mt-0.5">
              Підключення до REST API v3 для імпорту User Stories та публікації коментарів про виявлені розбіжності.
            </p>
          </div>

          <form (ngSubmit)="saveJira()" class="space-y-3 text-xs">
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block font-medium text-zinc-700 mb-1">Jira Base URL</label>
                <input type="text" [(ngModel)]="jiraCfg.baseUrl" name="jUrl" placeholder="https://team.atlassian.net"
                  class="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 font-mono focus:border-[#0F766E] focus:outline-none" />
              </div>
              <div>
                <label class="block font-medium text-zinc-700 mb-1">Ключ проєкту</label>
                <input type="text" [(ngModel)]="jiraCfg.projectKey" name="jProj" placeholder="PROJ"
                  class="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 font-mono focus:border-[#0F766E] focus:outline-none" />
              </div>
              <div>
                <label class="block font-medium text-zinc-700 mb-1">Email облікового запису</label>
                <input type="email" [(ngModel)]="jiraCfg.email" name="jEmail" placeholder="user@gmail.com"
                  class="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 focus:border-[#0F766E] focus:outline-none" />
              </div>
              <div>
                <label class="block font-medium text-zinc-700 mb-1">API Token</label>
                <input type="password" [(ngModel)]="jiraCfg.apiToken" name="jToken" placeholder="ATATT3x..."
                  class="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 font-mono focus:border-[#0F766E] focus:outline-none" />
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2.5 pt-1">
              <button type="submit" class="bg-[#0F766E] hover:bg-[#115E59] text-white px-4 py-2 rounded-lg font-medium transition">
                Зберегти підключення
              </button>
              <button
                type="button"
                (click)="syncJira()"
                [disabled]="syncingJira"
                class="bg-white hover:bg-zinc-50 text-zinc-800 border border-zinc-300 px-4 py-2 rounded-lg font-medium transition">
                {{ syncingJira ? 'Імпорт задач...' : 'Імпортувати задачі з Jira' }}
              </button>
            </div>

            <div *ngIf="jiraStatus" class="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
              {{ jiraStatus }}
            </div>
            <div *ngIf="jiraError" class="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700">
              {{ jiraError }}
            </div>
          </form>
        </div>
      </div>
    </div>
  `
})
export class IntegrationsComponent implements OnInit {
  private readonly api = inject(SpecBridgeApiService);
  @Output() storiesUpdated = new EventEmitter<void>();

  specs: ApiSpecification[] = [];
  lastExtractedBeliefs: ContextBelief[] = [];
  rawYamlInput = '';
  uploadingYaml = false;
  specMessage = '';
  specError = '';

  geminiCfg: GeminiConfig = { apiKey: '', model: 'gemini-2.5-flash', piiMasking: true };
  geminiSaved = false;

  jiraCfg: JiraConfig = { baseUrl: '', email: '', apiToken: '', projectKey: '' };
  syncingJira = false;
  jiraStatus = '';
  jiraError = '';

  ngOnInit(): void {
    this.loadSpecs();
    this.api.getGeminiConfig().subscribe(c => this.geminiCfg = c);
    this.api.getJiraConfig().subscribe(c => this.jiraCfg = c);
  }

  loadSpecs(): void {
    this.api.getSpecs().subscribe(s => this.specs = s);
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;
    const file = input.files[0];

    this.uploadingYaml = true;
    this.specMessage = '';
    this.specError = '';

    this.api.uploadSpecFile(file).subscribe({
      next: (res) => {
        this.uploadingYaml = false;
        this.lastExtractedBeliefs = res.extractedBeliefs || [];
        this.specMessage = `Специфікацію «${res.specification?.title}» завантажено. Додано ${this.lastExtractedBeliefs.length} обмежень.`;
        this.loadSpecs();
      },
      error: (err) => {
        this.uploadingYaml = false;
        this.specError = err?.error?.message || 'Помилка читання файлу специфікації.';
      }
    });
  }

  uploadRawYaml(): void {
    this.uploadingYaml = true;
    this.specMessage = '';
    this.specError = '';
    this.api.uploadRawYaml(this.rawYamlInput).subscribe({
      next: (res) => {
        this.uploadingYaml = false;
        this.lastExtractedBeliefs = res.extractedBeliefs || [];
        this.specMessage = `Специфікацію «${res.specification?.title}» успішно оброблено. Вилучено ${this.lastExtractedBeliefs.length} правил.`;
        this.loadSpecs();
      },
      error: (err) => {
        this.uploadingYaml = false;
        this.specError = err?.error?.message || 'Некоректний синтаксис OpenAPI YAML.';
      }
    });
  }

  saveGemini(): void {
    this.api.saveGeminiConfig(this.geminiCfg).subscribe(cfg => {
      this.geminiCfg = cfg;
      this.geminiSaved = true;
      setTimeout(() => this.geminiSaved = false, 3000);
    });
  }

  saveJira(): void {
    this.jiraStatus = '';
    this.jiraError = '';
    this.api.saveJiraConfig(this.jiraCfg).subscribe(cfg => {
      this.jiraCfg = cfg;
      this.jiraStatus = 'Параметри підключення до Jira збережено.';
    });
  }

  syncJira(): void {
    this.syncingJira = true;
    this.jiraStatus = '';
    this.jiraError = '';
    this.api.syncJiraIssues().subscribe({
      next: (stories) => {
        this.syncingJira = false;
        this.jiraStatus = `Синхронізовано ${stories.length} задач із проєкту ${this.jiraCfg.projectKey}.`;
        this.storiesUpdated.emit();
      },
      error: (err) => {
        this.syncingJira = false;
        this.jiraError = err?.error?.message || 'Не вдалося підключитися до Jira REST API.';
      }
    });
  }
}
