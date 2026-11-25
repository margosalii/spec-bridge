import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  AuthSession, ApiSpecification, UserStory, StoryRevision,
  ContextBelief, DiscrepancyAlert, ChatMessage, AuditRecord,
  GeminiConfig, JiraConfig, UserRole
} from '../models/specbridge.models';

@Injectable({ providedIn: 'root' })
export class SpecBridgeApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api';

  login(email: string, password: string): Observable<AuthSession> {
    return this.http.post<AuthSession>(`${this.base}/auth/login`, { email, password });
  }

  register(payload: { email: string; fullName: string; password: string; role: UserRole }): Observable<AuthSession> {
    return this.http.post<AuthSession>(`${this.base}/auth/register`, payload);
  }

  getStories(): Observable<UserStory[]> {
    return this.http.get<UserStory[]>(`${this.base}/stories`);
  }

  createStory(story: Partial<UserStory>): Observable<UserStory> {
    return this.http.post<UserStory>(`${this.base}/stories`, story);
  }

  getRevisions(storyId: number): Observable<StoryRevision[]> {
    return this.http.get<StoryRevision[]>(`${this.base}/stories/${storyId}/revisions`);
  }

  getSpecs(): Observable<ApiSpecification[]> {
    return this.http.get<ApiSpecification[]>(`${this.base}/specs`);
  }

  uploadSpecFile(file: File): Observable<any> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<any>(`${this.base}/specs/upload`, formData);
  }

  uploadRawYaml(yaml: string): Observable<any> {
    return this.http.post<any>(`${this.base}/specs/raw`, { yaml });
  }

  getMessages(storyId: number): Observable<ChatMessage[]> {
    return this.http.get<ChatMessage[]>(`${this.base}/stories/${storyId}/messages`);
  }

  postMessage(storyId: number, content: string): Observable<any> {
    return this.http.post<any>(`${this.base}/stories/${storyId}/messages`, { content });
  }

  getBeliefs(storyId: number): Observable<ContextBelief[]> {
    return this.http.get<ContextBelief[]>(`${this.base}/stories/${storyId}/beliefs`);
  }

  getAlerts(storyId: number): Observable<DiscrepancyAlert[]> {
    return this.http.get<DiscrepancyAlert[]>(`${this.base}/stories/${storyId}/alerts`);
  }

  resolveAlert(alertId: number, resolutionType: string): Observable<DiscrepancyAlert> {
    return this.http.post<DiscrepancyAlert>(`${this.base}/alerts/${alertId}/resolve`, { resolutionType });
  }

  rateAlert(alertId: number, rating: number): Observable<DiscrepancyAlert> {
    return this.http.post<DiscrepancyAlert>(`${this.base}/alerts/${alertId}/rate`, { rating });
  }

  pushAlertToJira(alertId: number): Observable<any> {
    return this.http.post<any>(`${this.base}/alerts/${alertId}/push-jira`, {});
  }

  getGeminiConfig(): Observable<GeminiConfig> {
    return this.http.get<GeminiConfig>(`${this.base}/integrations/gemini`);
  }

  saveGeminiConfig(cfg: GeminiConfig): Observable<GeminiConfig> {
    return this.http.post<GeminiConfig>(`${this.base}/integrations/gemini`, cfg);
  }

  getJiraConfig(): Observable<JiraConfig> {
    return this.http.get<JiraConfig>(`${this.base}/integrations/jira`);
  }

  saveJiraConfig(cfg: JiraConfig): Observable<JiraConfig> {
    return this.http.post<JiraConfig>(`${this.base}/integrations/jira`, cfg);
  }

  syncJiraIssues(): Observable<UserStory[]> {
    return this.http.post<UserStory[]>(`${this.base}/integrations/jira/sync`, {});
  }

  runBatchExperiment(dataset: any[], runs: number): Observable<any> {
    return this.http.post<any>(`${this.base}/experiments/batch`, { dataset, runs });
  }

  getAuditRecords(): Observable<AuditRecord[]> {
    return this.http.get<AuditRecord[]>(`${this.base}/audit`);
  }
}
