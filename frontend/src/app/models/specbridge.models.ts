export type UserRole = 'CUSTOMER' | 'DEVELOPER' | 'LLM_ASSISTANT' | 'SYSTEM';
export type BeliefStatus = 'ACTIVE' | 'SHARED' | 'MISSING' | 'CONFLICTING' | 'ABDUCED' | 'REVISED';
export type StoryStatus = 'OPEN' | 'CONFLICT_DETECTED' | 'RECONCILED';

export interface AuthSession {
  token: string;
  userId: number;
  email: string;
  fullName: string;
  role: UserRole;
}

export interface ApiSpecification {
  id: number;
  title: string;
  version: string;
  rawYaml: string;
  extractedConstraintsCount: number;
  uploadedBy: string;
  uploadedAt: string;
}

export interface UserStory {
  id: number;
  code: string;
  jiraIssueKey?: string;
  title: string;
  description: string;
  acceptanceCriteria: string;
  status: StoryStatus;
  revisionNumber: number;
  updatedAt: string;
}

export interface StoryRevision {
  id: number;
  storyId: number;
  revisionNumber: number;
  previousDescription: string;
  newDescription: string;
  resolutionSummary: string;
  approvedBy: string;
  createdAt: string;
}

export interface ContextBelief {
  id: number;
  storyId?: number;
  specId?: number;
  contextOwner: UserRole;
  predicateKey: string;
  folExpression: string;
  sourceText: string;
  status: BeliefStatus;
  confidence: number;
  globalInvariant: boolean;
  createdAt: string;
}

export interface DiscrepancyAlert {
  id: number;
  storyId: number;
  alertCode: string;
  z3Status: string;
  unsatCoreFormula: string;
  abducedAssumptionDelta: string;
  customerExplanation: string;
  developerExplanation: string;
  resolved: boolean;
  chosenResolution?: string;
  explanationRating?: number;
  z3LatencyMs: number;
  totalLatencyMs: number;
  proofHash: string;
  detectedAt: string;
}

export interface ChatMessage {
  id: number;
  storyId: number;
  senderName: string;
  senderRole: UserRole;
  content: string;
  maskedContent?: string;
  extractedFol?: string;
  linkedAlertId?: number;
  channel: string;
  createdAt: string;
}

export interface AuditRecord {
  id: number;
  storyId?: number;
  pipelineStage: string;
  actor: string;
  inputData: string;
  outputData: string;
  latencyMs: number;
  sha256Hash: string;
  createdAt: string;
}

export interface GeminiConfig {
  apiKey: string;
  model: string;
  piiMasking: boolean;
}

export interface JiraConfig {
  baseUrl: string;
  email: string;
  apiToken: string;
  projectKey: string;
}
