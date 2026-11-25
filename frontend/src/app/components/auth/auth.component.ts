import { Component, EventEmitter, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthSession, UserRole } from '../../models/specbridge.models';
import { SpecBridgeApiService } from '../../services/specbridge-api.service';

@Component({
  selector: 'app-auth',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="min-h-screen bg-[#F8F8F7] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div class="sm:mx-auto sm:w-full sm:max-w-md">
        <div class="flex items-center justify-center gap-2.5">
          <div class="w-9 h-9 rounded-lg bg-[#0F766E] flex items-center justify-center text-white font-semibold text-base tracking-tight shadow-sm">
            SB
          </div>
          <span class="text-xl font-bold tracking-tight text-zinc-900">SpecBridge</span>
        </div>
        <h2 class="mt-4 text-center text-lg font-semibold text-zinc-800">
          Робочий простір узгодження вимог
        </h2>
        <p class="mt-1 text-center text-xs text-zinc-500">
          Спільна робота замовника, команди розробки та формального верифікатора
        </p>
      </div>

      <div class="mt-6 sm:mx-auto sm:w-full sm:max-w-md">
        <div class="bg-white py-7 px-6 shadow-sm border border-zinc-200 rounded-xl space-y-5">
          <div class="flex border-b border-zinc-200 text-xs font-medium">
            <button
              type="button"
              (click)="mode = 'LOGIN'; errorMsg = ''"
              [ngClass]="mode === 'LOGIN'
                ? 'border-b-2 border-[#0F766E] text-[#0F766E]'
                : 'text-zinc-500 hover:text-zinc-800'"
              class="flex-1 pb-2.5 text-center transition">
              Вхід в акаунт
            </button>
            <button
              type="button"
              (click)="mode = 'REGISTER'; errorMsg = ''"
              [ngClass]="mode === 'REGISTER'
                ? 'border-b-2 border-[#0F766E] text-[#0F766E]'
                : 'text-zinc-500 hover:text-zinc-800'"
              class="flex-1 pb-2.5 text-center transition">
              Новий користувач
            </button>
          </div>

          <form (ngSubmit)="submit()" class="space-y-4 text-xs">
            <div *ngIf="mode === 'REGISTER'">
              <label class="block font-medium text-zinc-700 mb-1">Ім'я та прізвище</label>
              <input
                required
                [(ngModel)]="fullName"
                name="fullName"
                placeholder="Наприклад: Олена Коваленко"
                class="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 placeholder-zinc-400 focus:border-[#0F766E] focus:outline-none focus:ring-1 focus:ring-[#0F766E]" />
            </div>

            <div>
              <label class="block font-medium text-zinc-700 mb-1">Робоча пошта</label>
              <input
                required
                type="email"
                [(ngModel)]="email"
                name="email"
                placeholder="name@company.com"
                class="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 placeholder-zinc-400 focus:border-[#0F766E] focus:outline-none focus:ring-1 focus:ring-[#0F766E]" />
            </div>

            <div>
              <label class="block font-medium text-zinc-700 mb-1">Пароль</label>
              <input
                required
                type="password"
                [(ngModel)]="password"
                name="password"
                placeholder="••••••••"
                class="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 placeholder-zinc-400 focus:border-[#0F766E] focus:outline-none focus:ring-1 focus:ring-[#0F766E]" />
            </div>

            <div *ngIf="mode === 'REGISTER'">
              <label class="block font-medium text-zinc-700 mb-1.5">Ваша роль у проєкті</label>
              <div class="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  (click)="role = 'CUSTOMER'"
                  [ngClass]="role === 'CUSTOMER'
                    ? 'border-amber-600 bg-amber-50/70 text-amber-900 ring-1 ring-amber-600'
                    : 'border-zinc-200 bg-zinc-50/50 text-zinc-600 hover:bg-zinc-50'"
                  class="p-3 rounded-lg border text-left transition">
                  <div class="font-semibold">Замовник</div>
                  <div class="text-[11px] opacity-80 mt-0.5">Product Owner / Бізнес</div>
                </button>
                <button
                  type="button"
                  (click)="role = 'DEVELOPER'"
                  [ngClass]="role === 'DEVELOPER'
                    ? 'border-[#0F766E] bg-teal-50/70 text-teal-950 ring-1 ring-[#0F766E]'
                    : 'border-zinc-200 bg-zinc-50/50 text-zinc-600 hover:bg-zinc-50'"
                  class="p-3 rounded-lg border text-left transition">
                  <div class="font-semibold">Розробник</div>
                  <div class="text-[11px] opacity-80 mt-0.5">Інженер / Архітектор</div>
                </button>
              </div>
            </div>

            <div *ngIf="errorMsg" class="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700">
              {{ errorMsg }}
            </div>

            <button
              type="submit"
              [disabled]="loading"
              class="w-full rounded-lg bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white py-2.5 font-medium transition shadow-sm">
              {{ loading ? 'Виконується вхід...' : (mode === 'LOGIN' ? 'Увійти в SpecBridge' : 'Створити акаунт') }}
            </button>
          </form>

          <div class="pt-4 border-t border-zinc-100">
            <p class="text-[11px] text-zinc-400 text-center mb-2.5">Швидкий демо-вхід для перевірки ролей</p>
            <div class="grid grid-cols-2 gap-2">
              <button
                type="button"
                (click)="quickLogin('customer@specbridge.io', 'customer123')"
                class="py-2 px-3 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-amber-50 hover:border-amber-300 text-zinc-700 hover:text-amber-900 text-xs font-medium transition">
                Замовник (PO)
              </button>
              <button
                type="button"
                (click)="quickLogin('developer@specbridge.io', 'developer123')"
                class="py-2 px-3 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-teal-50 hover:border-teal-300 text-zinc-700 hover:text-teal-900 text-xs font-medium transition">
                Розробник (Tech)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `
})
export class AuthComponent {
  private readonly api = inject(SpecBridgeApiService);
  @Output() authenticated = new EventEmitter<AuthSession>();

  mode: 'LOGIN' | 'REGISTER' = 'LOGIN';
  email = '';
  password = '';
  fullName = '';
  role: UserRole = 'CUSTOMER';
  loading = false;
  errorMsg = '';

  quickLogin(email: string, pass: string): void {
    this.mode = 'LOGIN';
    this.email = email;
    this.password = pass;
    this.submit();
  }

  submit(): void {
    this.loading = true;
    this.errorMsg = '';

    const req$ = this.mode === 'LOGIN'
      ? this.api.login(this.email, this.password)
      : this.api.register({ email: this.email, fullName: this.fullName, password: this.password, role: this.role });

    req$.subscribe({
      next: (session) => {
        this.loading = false;
        localStorage.setItem('specbridge_session', JSON.stringify(session));
        this.authenticated.emit(session);
      },
      error: (err) => {
        this.loading = false;
        this.errorMsg = err?.error?.message || 'Не вдалося увійти. Перевірте правильність пошти та пароля.';
      }
    });
  }
}
