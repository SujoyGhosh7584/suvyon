export type User = {
  id: string;
  full_name: string;
  email: string;
  role: string;
  avatar_url: string | null;
  is_active: boolean;
  is_verified: boolean;
  email_verification_required: boolean;
  is_superuser: boolean;
  is_guest: boolean;
  guest_expires_at: string | null;
};

export type TokenResponse = {
  access_token: string;
  refresh_token: string;
  token_type: string;
};

export type Workspace = {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  is_archived: boolean;
  is_favourite: boolean;
};

export type Conversation = {
  id: string;
  workspace_id: string;
  title: string;
  provider: string | null;
  model: string | null;
  system_prompt: string | null;
  is_pinned: boolean;
  is_archived: boolean;
  parent_conversation_id?: string | null;
};

export type Message = {
  id: string;
  conversation_id: string;
  role: "user" | "assistant" | "system" | "tool";
  content: string;
  provider: string | null;
  model: string | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  is_edited: boolean;
};

export type Agent = {
  id: string;
  workspace_id: string;
  name: string;
  description: string | null;
  instructions: string | null;
  provider: string | null;
  model: string | null;
  tools: string | null;
  is_active: boolean;
  is_public: boolean;
};

export type SavedAgentRun = {
  id: string;
  agent_id: string;
  status: string;
  input: string;
  content: string;
  provider: string | null;
  model: string | null;
  pending_email: PendingEmailDraft | null;
  config: { provider: string | null; model: string | null };
  events: { kind: string; at: string; summary: string; tool?: string; arguments?: Record<string, string>; output?: string; provider?: string; model?: string }[];
};

export type KnowledgeBase = {
  id: string;
  workspace_id: string;
  name: string;
  description: string | null;
  embedding_model: string;
  is_active: boolean;
};

export type Document = {
  id: string;
  workspace_id: string;
  conversation_id: string | null;
  knowledge_base_id: string | null;
  name: string;
  mime_type: string;
  size_bytes: number;
  status: string;
  chunk_count: number | null;
  error_message: string | null;
};

export type ModelInfo = {
  provider: string;
  model_id: string;
  display_name: string;
  context_length: number;
  supports_streaming: boolean;
  cost_per_1k_input: number;
  cost_per_1k_output: number;
  capabilities: string[];
};

export type ApiKeyProvider = "groq" | "openrouter" | "gemini" | "cerebras" | "sambanova" | "huggingface" | "mistral" | "cohere" | "nvidia";

export type ApiKeyStatus = {
  provider: ApiKeyProvider;
  configured: boolean;
  hint: string | null;
};

export type ChatHistoryItem = {
  role: "user" | "assistant";
  content: string;
};

export type PendingEmailDraft = {
  to: string;
  subject: string;
  body: string;
  regards: string;
};

export type AgentRunResponse = {
  content: string;
  pending_email: PendingEmailDraft | null;
};

export type GitHubRepositoryOption = {
  installation_id: string;
  github_repo_id: number;
  full_name: string;
  default_branch: string;
  is_private: boolean;
};

export type GitHubProject = {
  id: string;
  full_name: string;
  default_branch: string;
  is_private: boolean;
};

export type RepositoryAnswer = { content: string; files: string[] };

export type GitHubProposal = {
  id: string;
  instruction: string;
  title: string;
  description: string;
  changes: { path: string; content: string; reason: string }[];
  status: string;
  pull_request_url: string | null;
};
