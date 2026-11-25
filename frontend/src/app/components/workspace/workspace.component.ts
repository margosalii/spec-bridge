import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import {
  AuthSession, ChatMessage, ContextBelief, DiscrepancyAlert,
  StoryRevision, UserStory
} from '../../models/specbridge.models';
import { SpecBridgeApiService } from '../../services/specbridge-api.service';

@Component({
  selector: 'app-workspace',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="grid grid-cols-12 gap-5 h-[calc(100vh-5.25rem)]">
      <!-- LEFT PANEL: Backlog & Active Specification -->
      <aside class="col-span-3 bg-white border border-zinc-200 rounded-xl flex flex-col overflow-hidden shadow-2xs">
        <div class="px-4 py-3 border-b border-zinc-200 flex items-center justify-between bg-zinc-50/60">
          <div>
            <h2 class="text-xs font-semibold uppercase tracking-wider text-zinc-500">Беклог вимог</h2>
          </div>
          <button
            (click)="showCreateModal = true"
            class="text-xs bg-[#0F766E] hover:bg-[#115E59] text-white px-2.5 py-1 rounded-md font-medium transition">
            + Додати
          </button>
        </div>

        <div class="overflow-y-auto p-2.5 space-y-1.5 max-h-[42%] border-b border-zinc-200">
          <div *ngIf="stories.length === 0" class="p-4 text-center text-xs text-zinc-400">
            Немає жодної вимоги. Створіть нову або імпортуйте з Jira у розділі «Підключення».
          </div>

          <button
            type="button"
            *ngFor="let st of stories"
            (click)="selectStory.emit(st)"
            [ngClass]="selectedStory?.id === st.id
              ? 'bg-teal-50/70 border-[#0F766E]/40 text-zinc-900'
              : 'bg-white border-transparent hover:bg-zinc-50 text-zinc-700'"
            class="w-full text-left p-2.5 rounded-lg border transition block">
            <div class="flex items-center justify-between mb-1">
              <span class="text-[11px] font-mono font-medium text-zinc-500">{{ st.code }}</span>
              <span
                *ngIf="st.status === 'CONFLICT_DETECTED'"
                class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                <span class="w-1.5 h-1.5 rounded-full bg-rose-600"></span> Розбіжність
              </span>
              <span
                *ngIf="st.status === 'RECONCILED'"
                class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-600"></span> Узгоджено
              </span>
              <span
                *ngIf="st.status === 'OPEN'"
                class="px-2 py-0.5 text-[10px] font-medium rounded-full bg-zinc-100 text-zinc-600">
                В роботі
              </span>
            </div>
            <div class="text-xs font-medium line-clamp-2 leading-snug">{{ st.title }}</div>
          </button>
        </div>

        <!-- Active User Story Document -->
        <div *ngIf="selectedStory" class="p-4 overflow-y-auto flex-1 space-y-4">
          <div class="flex items-center justify-between">
            <span class="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Документ вимоги · v{{ selectedStory.revisionNumber }}
            </span>
            <span *ngIf="selectedStory.jiraIssueKey" class="text-[11px] font-mono px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600">
              {{ selectedStory.jiraIssueKey }}
            </span>
          </div>

          <div>
            <h3 class="text-xs font-semibold text-zinc-900 mb-1.5">{{ selectedStory.title }}</h3>
            <p class="text-xs text-zinc-600 leading-relaxed bg-zinc-50 p-3 rounded-lg border border-zinc-200/80">
              {{ selectedStory.description }}
            </p>
          </div>

          <div>
            <div class="text-[11px] font-medium text-zinc-500 mb-1.5">Критерії прийнятності (Acceptance Criteria)</div>
            <pre class="text-xs text-zinc-700 whitespace-pre-wrap font-sans leading-relaxed bg-zinc-50 p-3 rounded-lg border border-zinc-200/80">{{ selectedStory.acceptanceCriteria }}</pre>
          </div>
        </div>
      </aside>

      <!-- CENTER PANEL: Collaborative Thread & Discrepancy Cards -->
      <section class="col-span-5 bg-white border border-zinc-200 rounded-xl flex flex-col overflow-hidden shadow-2xs">
        <div class="px-4 py-3 border-b border-zinc-200 flex items-center justify-between bg-zinc-50/60">
          <div>
            <h2 class="text-sm font-semibold text-zinc-900">Обговорення та перевірка сумісності</h2>
            <p class="text-[11px] text-zinc-500">
              Активна роль:
              <span class="font-medium text-zinc-800">{{ session.fullName }}</span>
              ({{ session.role === 'CUSTOMER' ? 'Замовник' : 'Розробник' }})
            </p>
          </div>

          <button
            *ngIf="selectedStory"
            (click)="loadStoryData(selectedStory.id)"
            class="text-xs px-2.5 py-1 rounded-md border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-600 transition">
            Оновити
          </button>
        </div>

        <div class="flex-1 overflow-y-auto p-4 space-y-4 bg-[#FAFAF9]">
          <div *ngIf="!selectedStory" class="text-center text-xs text-zinc-400 mt-12">
            Оберіть вимогу зі списку зліва, щоб почати обговорення.
          </div>

          <div *ngFor="let msg of messages" class="space-y-3">
            <!-- Standard Message Bubble -->
            <div
              [ngClass]="{
                'bg-white border-zinc-200 mr-6': msg.senderRole === 'DEVELOPER',
                'bg-amber-50/60 border-amber-200/80 ml-6': msg.senderRole === 'CUSTOMER',
                'bg-teal-50/50 border-teal-200': msg.senderRole === 'LLM_ASSISTANT'
              }"
              class="p-3.5 rounded-xl border shadow-2xs">
              <div class="flex items-center justify-between mb-1.5">
                <div class="flex items-center gap-2">
                  <span class="text-xs font-semibold text-zinc-900">{{ msg.senderName }}</span>
                  <span
                    class="text-[10px] px-1.5 py-0.5 rounded font-medium"
                    [ngClass]="{
                      'bg-amber-100 text-amber-800': msg.senderRole === 'CUSTOMER',
                      'bg-zinc-100 text-zinc-700': msg.senderRole === 'DEVELOPER',
                      'bg-teal-100 text-teal-800': msg.senderRole === 'LLM_ASSISTANT'
                    }">
                    {{ msg.senderRole === 'CUSTOMER' ? 'Замовник' : (msg.senderRole === 'DEVELOPER' ? 'Розробник' : 'SpecBridge Арбітр') }}
                  </span>
                </div>
                <span class="text-[10px] font-mono text-zinc-400">{{ msg.channel }}</span>
              </div>

              <p class="text-xs text-zinc-700 whitespace-pre-wrap leading-relaxed">{{ msg.content }}</p>

              <div *ngIf="msg.extractedFol" class="mt-2.5 pt-2 border-t border-zinc-200/70 flex items-center gap-1.5 text-[11px] font-mono text-zinc-500">
                <span class="text-zinc-400">Формалізація:</span>
                <code class="text-zinc-800 bg-zinc-100 px-1.5 py-0.5 rounded">{{ msg.extractedFol }}</code>
              </div>
            </div>

            <!-- Discrepancy Resolution Card -->
            <ng-container *ngIf="findAlert(msg.linkedAlertId) as alert">
              <div class="p-4 rounded-xl bg-white border-l-4 border-l-rose-600 border border-zinc-200 shadow-sm space-y-3">
                <div class="flex items-center justify-between">
                  <div>
                    <span class="text-xs font-bold text-rose-700">
                      Виявлено розбіжність {{ alert.alertCode }}
                    </span>
                    <span class="ml-2 text-[11px] text-zinc-400 font-mono">
                      {{ alert.totalLatencyMs }} мс
                    </span>
                  </div>

                  <!-- Perspective Toggle -->
                  <div class="inline-flex rounded-lg bg-zinc-100 p-0.5 text-[11px]">
                    <button
                      type="button"
                      (click)="explanationRoleView = 'CUSTOMER'"
                      [ngClass]="explanationRoleView === 'CUSTOMER' ? 'bg-white text-zinc-900 shadow-2xs font-medium' : 'text-zinc-500'"
                      class="px-2.5 py-1 rounded-md transition">
                      Для замовника
                    </button>
                    <button
                      type="button"
                      (click)="explanationRoleView = 'DEVELOPER'"
                      [ngClass]="explanationRoleView === 'DEVELOPER' ? 'bg-white text-zinc-900 shadow-2xs font-medium' : 'text-zinc-500'"
                      class="px-2.5 py-1 rounded-md transition">
                      Для розробника
                    </button>
                  </div>
                </div>

                <div class="text-xs text-zinc-700 leading-relaxed bg-zinc-50 p-3 rounded-lg border border-zinc-200/70">
                  {{ explanationRoleView === 'CUSTOMER' ? alert.customerExplanation : alert.developerExplanation }}
                </div>

                <div class="text-xs text-amber-900 bg-amber-50 border border-amber-200/80 p-2.5 rounded-lg">
                  <span class="font-semibold">Приховане припущення (TomAbd):</span>
                  {{ alert.abducedAssumptionDelta }}
                </div>

                <div *ngIf="selectedStory?.jiraIssueKey" class="flex items-center justify-between pt-0.5">
                  <button
                    type="button"
                    (click)="pushToJira(alert.id)"
                    class="text-xs text-[#0F766E] hover:underline font-medium">
                    Надіслати коментар у Jira ({{ selectedStory?.jiraIssueKey }}) →
                  </button>
                  <span *ngIf="jiraPushMsg" class="text-[11px] text-emerald-700 font-medium">{{ jiraPushMsg }}</span>
                </div>

                <div *ngIf="!alert.resolved" class="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    (click)="resolveAlert(alert.id, 'ACCEPT_TECHNICAL')"
                    class="text-left p-2.5 rounded-lg border border-zinc-300 bg-white hover:border-[#0F766E] hover:bg-teal-50/40 transition">
                    <div class="text-xs font-semibold text-zinc-900">Прийняти обмеження API</div>
                    <div class="text-[11px] text-zinc-500 mt-0.5">Уточнити бізнес-вимогу під специфікацію</div>
                  </button>
                  <button
                    type="button"
                    (click)="resolveAlert(alert.id, 'ADAPT_ARCHITECTURE')"
                    class="text-left p-2.5 rounded-lg border border-zinc-300 bg-white hover:border-amber-600 hover:bg-amber-50/40 transition">
                    <div class="text-xs font-semibold text-zinc-900">Розширити архітектуру</div>
                    <div class="text-[11px] text-zinc-500 mt-0.5">Змінити API під очікування замовника</div>
                  </button>
                </div>

                <div *ngIf="alert.resolved" class="flex items-center justify-between text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg">
                  <span class="font-medium">Узгоджено: {{ alert.chosenResolution === 'ACCEPT_TECHNICAL' ? 'Прийнято обмеження API' : 'Адаптація архітектури' }}</span>
                  <div class="flex items-center gap-1">
                    <span class="text-[11px] text-zinc-500 mr-1">Корисність пояснення:</span>
                    <button
                      type="button"
                      *ngFor="let s of [1, 2, 3, 4, 5]"
                      (click)="rateAlert(alert.id, s)"
                      [ngClass]="(alert.explanationRating ?? 0) >= s ? 'text-amber-500' : 'text-zinc-300'"
                      class="text-sm leading-none">
                      ★
                    </button>
                  </div>
                </div>
              </div>
            </ng-container>
          </div>
        </div>

        <div *ngIf="errorBanner" class="mx-4 mb-2 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
          {{ errorBanner }}
        </div>

        <!-- Message Input -->
        <div class="p-3 border-t border-zinc-200 bg-white flex gap-2">
          <input
            type="text"
            [(ngModel)]="messageText"
            (keydown.enter)="send()"
            [disabled]="!selectedStory || sending"
            [placeholder]="session.role === 'CUSTOMER'
              ? 'Опишіть очікувану поведінку системи...'
              : 'Додайте технічний коментар або обмеження...'"
            class="flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 placeholder-zinc-400 focus:border-[#0F766E] focus:outline-none focus:ring-1 focus:ring-[#0F766E]" />
          <button
            type="button"
            [disabled]="!selectedStory || sending || !messageText.trim()"
            (click)="send()"
            class="bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white px-4 py-2 rounded-lg text-xs font-medium transition">
            {{ sending ? 'Перевірка...' : 'Надіслати' }}
          </button>
        </div>
      </section>

      <!-- RIGHT PANEL: Mental Contexts, Z3 Proof & Revision History -->
      <aside class="col-span-4 bg-white border border-zinc-200 rounded-xl flex flex-col overflow-hidden shadow-2xs">
        <div class="px-3 py-2 border-b border-zinc-200 flex gap-1 bg-zinc-50/60">
          <button
            type="button"
            (click)="rightTab = 'CONTEXTS'"
            [ngClass]="rightTab === 'CONTEXTS' ? 'bg-white text-zinc-900 shadow-2xs border-zinc-200' : 'text-zinc-500 border-transparent hover:text-zinc-800'"
            class="flex-1 py-1.5 text-xs font-medium rounded-lg border transition">
            Моделі сторін ({{ beliefs.length }})
          </button>
          <button
            type="button"
            (click)="rightTab = 'Z3_CORE'"
            [ngClass]="rightTab === 'Z3_CORE' ? 'bg-white text-zinc-900 shadow-2xs border-zinc-200' : 'text-zinc-500 border-transparent hover:text-zinc-800'"
            class="flex-1 py-1.5 text-xs font-medium rounded-lg border transition">
            Логічне ядро ({{ alerts.length }})
          </button>
          <button
            type="button"
            (click)="rightTab = 'REVISIONS'"
            [ngClass]="rightTab === 'REVISIONS' ? 'bg-white text-zinc-900 shadow-2xs border-zinc-200' : 'text-zinc-500 border-transparent hover:text-zinc-800'"
            class="flex-1 py-1.5 text-xs font-medium rounded-lg border transition">
            Ревізії ({{ revisions.length }})
          </button>
        </div>

        <div class="flex-1 overflow-y-auto p-3.5 space-y-2.5">
          <ng-container *ngIf="rightTab === 'CONTEXTS'">
            <div *ngIf="beliefs.length === 0" class="text-xs text-zinc-400 text-center mt-8">
              Контекст порожній. Імпортуйте api.yaml або напишіть повідомлення в чаті.
            </div>
            <div *ngFor="let b of beliefs"
              [ngClass]="{
                'border-rose-300 bg-rose-50/40': b.status === 'CONFLICTING',
                'border-amber-300 bg-amber-50/40 border-dashed': b.status === 'ABDUCED',
                'border-emerald-300 bg-emerald-50/40': b.status === 'SHARED',
                'border-zinc-200 bg-zinc-50/50': b.status !== 'CONFLICTING' && b.status !== 'ABDUCED' && b.status !== 'SHARED'
              }"
              class="p-3 rounded-lg border text-xs space-y-1.5">
              <div class="flex items-center justify-between">
                <span class="font-semibold text-[11px]"
                  [ngClass]="b.contextOwner === 'CUSTOMER' ? 'text-amber-800' : 'text-[#0F766E]'">
                  {{ b.contextOwner === 'CUSTOMER' ? 'Замовник' : 'Розробник / API' }}
                </span>
                <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-zinc-200 text-zinc-600">
                  {{ b.status }}
                </span>
              </div>
              <code class="block text-[11px] font-mono text-zinc-800 bg-white px-2 py-1 rounded border border-zinc-200/70">
                {{ b.folExpression }}
              </code>
              <p class="text-[11px] text-zinc-600 leading-relaxed">{{ b.sourceText }}</p>
            </div>
          </ng-container>

          <ng-container *ngIf="rightTab === 'Z3_CORE'">
            <div *ngIf="alerts.length === 0" class="text-xs text-zinc-400 text-center mt-8">
              Логічних суперечностей для цієї вимоги не зафіксовано.
            </div>
            <div *ngFor="let al of alerts" class="p-3 rounded-lg bg-zinc-50 border border-zinc-200 space-y-2.5 text-xs">
              <div class="flex items-center justify-between">
                <span class="font-mono font-semibold text-zinc-900">{{ al.alertCode }} · {{ al.z3Status }}</span>
                <span class="text-[11px] font-mono text-zinc-500">Z3: {{ al.z3LatencyMs }} мс</span>
              </div>
              <div>
                <span class="text-[11px] font-medium text-zinc-500 block mb-1">Конфліктні твердження (Unsat Core):</span>
                <code class="text-[11px] text-rose-800 block bg-rose-50 border border-rose-200 p-2 rounded break-all">
                  {{ al.unsatCoreFormula }}
                </code>
              </div>
              <div>
                <span class="text-[11px] font-medium text-zinc-500 block mb-1">Відновлена передумова (TomAbd):</span>
                <p class="text-[11px] text-zinc-700 bg-white border border-zinc-200 p-2 rounded">
                  {{ al.abducedAssumptionDelta }}
                </p>
              </div>
              <div class="text-[10px] font-mono text-zinc-400">Контрольна сума: {{ al.proofHash }}</div>
            </div>
          </ng-container>

          <ng-container *ngIf="rightTab === 'REVISIONS'">
            <div *ngIf="revisions.length === 0" class="text-xs text-zinc-400 text-center mt-8">
              Історія змін порожня. Після узгодження розбіжності тут з'явиться нова версія специфікації.
            </div>
            <div *ngFor="let rev of revisions" class="p-3 rounded-lg bg-zinc-50 border border-zinc-200 space-y-2 text-xs">
              <div class="flex items-center justify-between">
                <span class="font-semibold text-zinc-900">Версія #{{ rev.revisionNumber }}</span>
                <span class="text-[11px] text-zinc-500">{{ rev.approvedBy }}</span>
              </div>
              <div class="text-[11px] text-[#0F766E] font-medium">{{ rev.resolutionSummary }}</div>
              <div class="p-2 rounded bg-rose-50/70 border border-rose-200/70 text-[11px] text-zinc-500 line-through">
                {{ rev.previousDescription }}
              </div>
              <div class="p-2 rounded bg-emerald-50/70 border border-emerald-200/70 text-[11px] text-zinc-800">
                {{ rev.newDescription }}
              </div>
            </div>
          </ng-container>
        </div>
      </aside>

      <!-- Create User Story Modal -->
      <div *ngIf="showCreateModal" class="fixed inset-0 bg-zinc-900/40 backdrop-blur-2xs flex items-center justify-center z-50 p-4">
        <form (ngSubmit)="createNewStory()" class="bg-white border border-zinc-200 rounded-xl p-6 w-full max-w-lg space-y-4 text-xs shadow-xl">
          <h3 class="text-base font-semibold text-zinc-900">Нова користувацька історія</h3>
          <div>
            <label class="block font-medium text-zinc-700 mb-1">Назва вимоги</label>
            <input required [(ngModel)]="newTitle" name="title"
              class="w-full rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900 focus:border-[#0F766E] focus:outline-none" />
          </div>
          <div>
            <label class="block font-medium text-zinc-700 mb-1">Ключ задачі в Jira (необов'язково)</label>
            <input [(ngModel)]="newJiraKey" name="jiraKey" placeholder="Наприклад: PROJ-14"
              class="w-full rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900 font-mono focus:border-[#0F766E] focus:outline-none" />
          </div>
          <div>
            <label class="block font-medium text-zinc-700 mb-1">Опис (User Story)</label>
            <textarea required rows="3" [(ngModel)]="newDesc" name="desc"
              class="w-full rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900 focus:border-[#0F766E] focus:outline-none"></textarea>
          </div>
          <div>
            <label class="block font-medium text-zinc-700 mb-1">Критерії прийнятності</label>
            <textarea rows="2" [(ngModel)]="newAc" name="ac"
              class="w-full rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900 focus:border-[#0F766E] focus:outline-none"></textarea>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" (click)="showCreateModal = false" class="px-3.5 py-2 text-zinc-600 hover:text-zinc-900">Скасувати</button>
            <button type="submit" class="px-4 py-2 bg-[#0F766E] hover:bg-[#115E59] text-white rounded-lg font-medium">Зберегти</button>
          </div>
        </form>
      </div>
    </div>
  `
})
export class WorkspaceComponent implements OnChanges {
  private readonly api = inject(SpecBridgeApiService);

  @Input({ required: true }) session!: AuthSession;
  @Input() stories: UserStory[] = [];
  @Input() selectedStory: UserStory | null = null;
  @Output() selectStory = new EventEmitter<UserStory>();
  @Output() refreshStories = new EventEmitter<void>();

  messages: ChatMessage[] = [];
  beliefs: ContextBelief[] = [];
  alerts: DiscrepancyAlert[] = [];
  revisions: StoryRevision[] = [];

  messageText = '';
  sending = false;
  errorBanner = '';
  jiraPushMsg = '';

  rightTab: 'CONTEXTS' | 'Z3_CORE' | 'REVISIONS' = 'CONTEXTS';
  explanationRoleView: 'CUSTOMER' | 'DEVELOPER' = 'CUSTOMER';

  showCreateModal = false;
  newTitle = '';
  newJiraKey = '';
  newDesc = '';
  newAc = '';

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['session'] && this.session) {
      this.explanationRoleView = this.session.role === 'DEVELOPER' ? 'DEVELOPER' : 'CUSTOMER';
    }
    if (changes['selectedStory'] && this.selectedStory) {
      this.loadStoryData(this.selectedStory.id);
    }
  }

  loadStoryData(storyId: number): void {
    forkJoin({
      messages: this.api.getMessages(storyId),
      beliefs: this.api.getBeliefs(storyId),
      alerts: this.api.getAlerts(storyId),
      revisions: this.api.getRevisions(storyId)
    }).subscribe(({ messages, beliefs, alerts, revisions }) => {
      this.messages = messages;
      this.beliefs = beliefs;
      this.alerts = alerts;
      this.revisions = revisions;
    });
  }

  findAlert(alertId?: number): DiscrepancyAlert | undefined {
    return alertId ? this.alerts.find(a => a.id === alertId) : undefined;
  }

  send(): void {
    if (!this.selectedStory || !this.messageText.trim()) return;
    this.sending = true;
    this.errorBanner = '';

    this.api.postMessage(this.selectedStory.id, this.messageText).subscribe({
      next: () => {
        this.messageText = '';
        this.sending = false;
        this.refreshStories.emit();
        if (this.selectedStory) {
          this.loadStoryData(this.selectedStory.id);
        }
      },
      error: (err) => {
        this.sending = false;
        this.errorBanner = err?.error?.message || 'Помилка обробки повідомлення. Перевірте ключ Gemini у розділі «Підключення».';
      }
    });
  }

  resolveAlert(alertId: number, resolutionType: string): void {
    if (!this.selectedStory) return;
    this.api.resolveAlert(alertId, resolutionType).subscribe(() => {
      this.refreshStories.emit();
      if (this.selectedStory) {
        this.loadStoryData(this.selectedStory.id);
      }
    });
  }

  rateAlert(alertId: number, rating: number): void {
    if (!this.selectedStory) return;
    this.api.rateAlert(alertId, rating).subscribe(() => {
      if (this.selectedStory) {
        this.loadStoryData(this.selectedStory.id);
      }
    });
  }

  pushToJira(alertId: number): void {
    this.jiraPushMsg = '';
    this.api.pushAlertToJira(alertId).subscribe({
      next: (res) => {
        this.jiraPushMsg = res.status;
      },
      error: (err) => {
        this.errorBanner = err?.error?.message || 'Не вдалося опублікувати коментар у Jira.';
      }
    });
  }

  createNewStory(): void {
    if (!this.newTitle.trim() || !this.newDesc.trim()) return;
    this.api.createStory({
      title: this.newTitle,
      jiraIssueKey: this.newJiraKey || undefined,
      description: this.newDesc,
      acceptanceCriteria: this.newAc || '- GIVEN базові умови виконано, WHEN дію ініційовано, THEN система повертає очікуваний результат.'
    }).subscribe((created) => {
      this.showCreateModal = false;
      this.newTitle = '';
      this.newJiraKey = '';
      this.newDesc = '';
      this.newAc = '';
      this.refreshStories.emit();
      this.selectStory.emit(created);
    });
  }
}
