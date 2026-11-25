import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthSession, UserStory } from './models/specbridge.models';
import { SpecBridgeApiService } from './services/specbridge-api.service';
import { AuthComponent } from './components/auth/auth.component';
import { WorkspaceComponent } from './components/workspace/workspace.component';
import { IntegrationsComponent } from './components/integrations/integrations.component';
import { ExperimentsComponent } from './components/experiments/experiments.component';
import { AuditComponent } from './components/audit/audit.component';

type NavTab = 'WORKSPACE' | 'INTEGRATIONS' | 'EXPERIMENTS' | 'AUDIT';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule,
    AuthComponent,
    WorkspaceComponent,
    IntegrationsComponent,
    ExperimentsComponent,
    AuditComponent
  ],
  template: `
    <app-auth *ngIf="!session" (authenticated)="onAuthenticated($event)"></app-auth>

    <div *ngIf="session" class="min-h-screen bg-[#F8F8F7] text-zinc-900 flex flex-col">
      <!-- Clean Editorial Top Navigation -->
      <header class="border-b border-zinc-200 bg-white px-6 py-2.5 flex items-center justify-between sticky top-0 z-30">
        <div class="flex items-center gap-6">
          <div class="flex items-center gap-2.5">
            <div class="w-7 h-7 rounded-md bg-[#0F766E] flex items-center justify-center font-semibold text-white text-xs tracking-tight">
              SB
            </div>
            <span class="text-base font-bold tracking-tight text-zinc-900">SpecBridge</span>
          </div>

          <nav class="flex items-center gap-1">
            <button
              type="button"
              (click)="activeTab = 'WORKSPACE'"
              [ngClass]="activeTab === 'WORKSPACE'
                ? 'bg-zinc-100 text-zinc-900 font-semibold'
                : 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50'"
              class="px-3 py-1.5 rounded-lg text-xs transition">
              Узгодження вимог
            </button>
            <button
              type="button"
              (click)="activeTab = 'INTEGRATIONS'"
              [ngClass]="activeTab === 'INTEGRATIONS'
                ? 'bg-zinc-100 text-zinc-900 font-semibold'
                : 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50'"
              class="px-3 py-1.5 rounded-lg text-xs transition">
              Підключення та api.yaml
            </button>
            <button
              type="button"
              (click)="activeTab = 'EXPERIMENTS'"
              [ngClass]="activeTab === 'EXPERIMENTS'
                ? 'bg-zinc-100 text-zinc-900 font-semibold'
                : 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50'"
              class="px-3 py-1.5 rounded-lg text-xs transition">
              Пакетне тестування
            </button>
            <button
              type="button"
              (click)="activeTab = 'AUDIT'"
              [ngClass]="activeTab === 'AUDIT'
                ? 'bg-zinc-100 text-zinc-900 font-semibold'
                : 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50'"
              class="px-3 py-1.5 rounded-lg text-xs transition">
              Журнал перевірок
            </button>
          </nav>
        </div>

        <div class="flex items-center gap-3">
          <div class="flex items-center gap-2 text-xs">
            <span class="font-medium text-zinc-700">{{ session.fullName }}</span>
            <span
              class="px-2 py-0.5 rounded-full text-[11px] font-medium"
              [ngClass]="session.role === 'CUSTOMER'
                ? 'bg-amber-100 text-amber-900'
                : 'bg-teal-100 text-teal-900'">
              {{ session.role === 'CUSTOMER' ? 'Замовник' : 'Розробник' }}
            </span>
          </div>

          <button
            type="button"
            (click)="logout()"
            class="px-2.5 py-1.5 rounded-lg text-xs border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-600 hover:text-zinc-900 transition">
            Вийти
          </button>
        </div>
      </header>

      <main class="flex-1 p-5 max-w-[1600px] w-full mx-auto">
        <app-workspace
          *ngIf="activeTab === 'WORKSPACE'"
          [session]="session"
          [stories]="stories"
          [selectedStory]="selectedStory"
          (selectStory)="selectedStory = $event"
          (refreshStories)="loadStories()">
        </app-workspace>

        <app-integrations
          *ngIf="activeTab === 'INTEGRATIONS'"
          (storiesUpdated)="loadStories()">
        </app-integrations>

        <app-experiments
          *ngIf="activeTab === 'EXPERIMENTS'">
        </app-experiments>

        <app-audit
          *ngIf="activeTab === 'AUDIT'">
        </app-audit>
      </main>
    </div>
  `
})
export class AppComponent implements OnInit {
  private readonly api = inject(SpecBridgeApiService);

  session: AuthSession | null = null;
  activeTab: NavTab = 'WORKSPACE';
  stories: UserStory[] = [];
  selectedStory: UserStory | null = null;

  ngOnInit(): void {
    const saved = localStorage.getItem('specbridge_session');
    if (saved) {
      try {
        this.session = JSON.parse(saved);
        this.loadStories();
      } catch {
        localStorage.removeItem('specbridge_session');
      }
    }
  }

  onAuthenticated(session: AuthSession): void {
    this.session = session;
    this.loadStories();
  }

  logout(): void {
    localStorage.removeItem('specbridge_session');
    this.session = null;
  }

  loadStories(): void {
    this.api.getStories().subscribe(list => {
      this.stories = list;
      if (list.length > 0) {
        if (!this.selectedStory) {
          this.selectedStory = list[0];
        } else {
          const updated = list.find(s => s.id === this.selectedStory!.id);
          if (updated) {
            this.selectedStory = updated;
          }
        }
      }
    });
  }
}
