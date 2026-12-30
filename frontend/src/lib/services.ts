import { api, apiUrl, authenticatedFetch } from "@/lib/api";
import type {
  Agent,
  Conversation,
  Document,
  KnowledgeBase,
  Message,
  ModelInfo,
  TokenResponse,
  User,
  Workspace,
  ChatHistoryItem,
  AgentRunResponse,
  PendingEmailDraft,
  GitHubProject,
  GitHubProposal,
  GitHubRepositoryOption,
  RepositoryAnswer,
  SavedAgentRun,
  ApiKeyProvider,
  ApiKeyStatus,
} from "@/types/api";

export const authApi = {
  register: (payload: {
    full_name: string;
    email: string;
    password: string;
    email_verification_required: boolean;
  }) =>
    api.post<User>("/auth/register", payload).then((r) => r.data),
  guestTrial: () => api.post<TokenResponse>("/auth/guest").then((r) => r.data),
  endGuestTrial: () => api.post("/auth/guest/end"),
  guestHeartbeat: () => api.post("/auth/guest/heartbeat"),
  login: async (email: string, password: string) => {
    const body = new URLSearchParams();
    body.set("username", email);
    body.set("password", password);
    const { data } = await api.post<TokenResponse>("/auth/login", body, {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
    return data;
  },
  logout: () => api.post("/auth/logout"),
  changePassword: (current_password: string, new_password: string) =>
    api.post("/auth/change-password", { current_password, new_password }),
  verifyEmail: (email: string, code: string) =>
    api.post<User>("/auth/verify-email", { email, code }).then((r) => r.data),
  resendVerification: (email: string) =>
    api.post<{ message: string }>("/auth/resend-verification", { email }).then((r) => r.data),
  forgotPassword: (email: string) =>
    api.post<{ message: string }>("/auth/forgot-password", { email }).then((r) => r.data),
  resetPassword: (email: string, code: string, new_password: string) =>
    api.post("/auth/reset-password", { email, code, new_password }),
  oauthProviders: () =>
    api.get<Record<"google" | "github", boolean>>("/auth/oauth/providers").then((r) => r.data),
  exchangeOAuth: (ticket: string) =>
    api.post<TokenResponse>("/auth/oauth/exchange", { ticket }).then((r) => r.data),
};

export const usersApi = {
  me: () => api.get<User>("/users/me").then((r) => r.data),
  updateMe: (payload: { full_name?: string; avatar_url?: string }) =>
    api.patch<User>("/users/me", payload).then((r) => r.data),
  appearance: () =>
    api
      .get<UserAppearanceSettings>("/users/me/settings/appearance")
      .then((r) => r.data),
  updateAppearance: (payload: Partial<UserAppearanceSettings>) =>
    api
      .patch<UserAppearanceSettings>("/users/me/settings/appearance", payload)
      .then((r) => r.data),
  deleteMe: () => api.delete("/users/me", { data: { confirmation: "DELETE" } }),
};

export type UserAppearanceSettings = {
  theme: string;
  font_scale: number;
  text_color: string | null;
};

export const apiKeysApi = {
  list: () => api.get<ApiKeyStatus[]>("/users/me/api-keys").then((r) => r.data),
  save: (provider: ApiKeyProvider, api_key: string) =>
    api.put<ApiKeyStatus>(`/users/me/api-keys/${provider}`, { api_key }).then((r) => r.data),
  remove: (provider: ApiKeyProvider) => api.delete(`/users/me/api-keys/${provider}`),
};

export const workspacesApi = {
  list: () => api.get<Workspace[]>("/workspaces").then((r) => r.data),
  get: (id: string) => api.get<Workspace>(`/workspaces/${id}`).then((r) => r.data),
  create: (payload: { name: string; description?: string }) =>
    api.post<Workspace>("/workspaces", payload).then((r) => r.data),
  update: (id: string, payload: { name?: string; description?: string }) =>
    api.patch<Workspace>(`/workspaces/${id}`, payload).then((r) => r.data),
  remove: (id: string) => api.delete(`/workspaces/${id}`),
  archive: (id: string) =>
    api.post<Workspace>(`/workspaces/${id}/archive`).then((r) => r.data),
  restore: (id: string) =>
    api.post<Workspace>(`/workspaces/${id}/restore`).then((r) => r.data),
  favourite: (id: string) =>
    api.post<Workspace>(`/workspaces/${id}/favourite`).then((r) => r.data),
  unfavourite: (id: string) =>
    api.delete<Workspace>(`/workspaces/${id}/favourite`).then((r) => r.data),
};

export const conversationsApi = {
  branch: (workspaceId: string, conversationId: string, payload: { title: string; through_message_id?: string | null }) =>
    api.post<Conversation>(`/workspaces/${workspaceId}/conversations/${conversationId}/branch`, payload).then((r) => r.data),
  merge: (workspaceId: string, payload: { conversation_ids: string[]; title: string; focus: string; provider?: string | null; model?: string | null }) =>
    api.post<Conversation>(`/workspaces/${workspaceId}/conversations/merge`, payload).then((r) => r.data),
  list: (workspaceId: string) =>
    api
      .get<Conversation[]>(`/workspaces/${workspaceId}/conversations`)
      .then((r) => r.data),
  create: (
    workspaceId: string,
    payload: {
      title: string;
      provider?: string | null;
      model?: string | null;
      system_prompt?: string | null;
    },
  ) =>
    api
      .post<Conversation>(`/workspaces/${workspaceId}/conversations`, payload)
      .then((r) => r.data),
  get: (workspaceId: string, conversationId: string) =>
    api
      .get<Conversation>(`/workspaces/${workspaceId}/conversations/${conversationId}`)
      .then((r) => r.data),
  update: (
    workspaceId: string,
    conversationId: string,
    payload: Partial<Conversation>,
  ) =>
    api
      .patch<Conversation>(
        `/workspaces/${workspaceId}/conversations/${conversationId}`,
        payload,
      )
      .then((r) => r.data),
  remove: (workspaceId: string, conversationId: string) =>
    api.delete(`/workspaces/${workspaceId}/conversations/${conversationId}`),
  messages: (workspaceId: string, conversationId: string) =>
    api
      .get<Message[]>(
        `/workspaces/${workspaceId}/conversations/${conversationId}/messages`,
      )
      .then((r) => r.data),
  documents: (workspaceId: string, conversationId: string) =>
    api
      .get<Document[]>(
        `/workspaces/${workspaceId}/conversations/${conversationId}/documents`,
      )
      .then((r) => r.data),
  uploadDocument: (workspaceId: string, conversationId: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return api
      .post<Document>(
        `/workspaces/${workspaceId}/conversations/${conversationId}/documents`,
        form,
      )
      .then((r) => r.data);
  },
  sendMessage: (
    workspaceId: string,
    conversationId: string,
    payload: {
      content: string;
      provider?: string | null;
      model?: string | null;
      knowledge_base_id?: string | null;
      knowledge_base_ids?: string[] | null;
      mode?: string | null;
    },
  ) =>
    api
      .post<Message>(
        `/workspaces/${workspaceId}/conversations/${conversationId}/messages`,
        payload,
      )
      .then((r) => r.data),
  streamMessage: async (
    workspaceId: string,
    conversationId: string,
    payload: {
      content: string;
      provider?: string | null;
      model?: string | null;
      knowledge_base_id?: string | null;
      knowledge_base_ids?: string[] | null;
      mode?: string | null;
    },
    onToken: (content: string) => void,
    onStatus: (message: string) => void,
  ) => {
    const response = await authenticatedFetch(
      apiUrl(`/workspaces/${workspaceId}/conversations/${conversationId}/messages/stream`),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    );
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new Error(body?.detail || `The chat request failed (${response.status}).`);
    }
    if (!response.body) throw new Error("The server did not provide a response stream.");

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let finished = false;

    while (!finished) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      buffer = buffer.replace(/\r\n/g, "\n");
      let boundary = buffer.indexOf("\n\n");
      while (boundary !== -1) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        let eventName = "message";
        const data: string[] = [];
        for (const line of frame.split("\n")) {
          if (line.startsWith("event:")) eventName = line.slice(6).trim();
          else if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
        }
        const payloadText = data.join("\n");
        if (eventName === "token") {
          const event = JSON.parse(payloadText) as { content: string };
          onToken(event.content);
        } else if (eventName === "status") {
          const event = JSON.parse(payloadText) as { message: string };
          onStatus(event.message);
        } else if (eventName === "error") {
          const event = JSON.parse(payloadText) as { message: string };
          throw new Error(event.message);
        } else if (eventName === "done") {
          finished = true;
          break;
        }
        boundary = buffer.indexOf("\n\n");
      }
      if (done) break;
    }
    if (!finished) throw new Error("The response stream ended before the answer was complete.");
  },
};

export const agentsApi = {
  runs: (workspaceId: string, agentId: string) => api.get<SavedAgentRun[]>(`/workspaces/${workspaceId}/agents/${agentId}/runs`).then((r) => r.data),
  startRun: (workspaceId: string, agentId: string, payload: { content: string; provider: string | null; model: string | null }) => api.post<SavedAgentRun>(`/workspaces/${workspaceId}/agents/${agentId}/runs`, payload).then((r) => r.data),
  stopRun: (workspaceId: string, agentId: string, runId: string) => api.post<SavedAgentRun>(`/workspaces/${workspaceId}/agents/${agentId}/runs/${runId}/stop`).then((r) => r.data),
  list: (workspaceId: string) =>
    api.get<Agent[]>(`/workspaces/${workspaceId}/agents`).then((r) => r.data),
  tools: (workspaceId: string) =>
    api.get<string[]>(`/workspaces/${workspaceId}/agents/tools`).then((r) => r.data),
  get: (workspaceId: string, agentId: string) =>
    api
      .get<Agent>(`/workspaces/${workspaceId}/agents/${agentId}`)
      .then((r) => r.data),
  messages: (workspaceId: string, agentId: string) =>
    api
      .get<ChatHistoryItem[]>(`/workspaces/${workspaceId}/agents/${agentId}/messages`)
      .then((r) => r.data),
  clearMessages: (workspaceId: string, agentId: string) =>
    api.delete(`/workspaces/${workspaceId}/agents/${agentId}/messages`),
  create: (
    workspaceId: string,
    payload: {
      name: string;
      description?: string | null;
      instructions?: string | null;
      provider?: string | null;
      model?: string | null;
      tools?: string | null;
      is_public?: boolean;
    },
  ) =>
    api
      .post<Agent>(`/workspaces/${workspaceId}/agents`, payload)
      .then((r) => r.data),
  update: (
    workspaceId: string,
    agentId: string,
    payload: Partial<{
      name: string;
      description: string | null;
      instructions: string | null;
      provider: string | null;
      model: string | null;
      tools: string | null;
      is_active: boolean;
      is_public: boolean;
    }>,
  ) =>
    api
      .patch<Agent>(`/workspaces/${workspaceId}/agents/${agentId}`, payload)
      .then((r) => r.data),
  remove: (workspaceId: string, agentId: string) =>
    api.delete(`/workspaces/${workspaceId}/agents/${agentId}`),
  run: (
    workspaceId: string,
    agentId: string,
    payload: { content: string; history?: ChatHistoryItem[] | null },
  ) =>
    api
      .post<AgentRunResponse>(
        `/workspaces/${workspaceId}/agents/${agentId}/run`,
        payload,
      )
      .then((r) => r.data),
  sendEmail: (
    workspaceId: string,
    agentId: string,
    payload: PendingEmailDraft,
    runId?: string,
  ) =>
    api
      .post<{ message: string }>(
        `/workspaces/${workspaceId}/agents/${agentId}/email/send`,
          { ...payload, confirmed: true, run_id: runId },
      )
      .then((r) => r.data),
};

export const knowledgeApi = {
  list: (workspaceId: string) =>
    api
      .get<KnowledgeBase[]>(`/workspaces/${workspaceId}/knowledge-bases`)
      .then((r) => r.data),
  create: (
    workspaceId: string,
    payload: { name: string; description?: string; embedding_model?: string },
  ) =>
    api
      .post<KnowledgeBase>(`/workspaces/${workspaceId}/knowledge-bases`, payload)
      .then((r) => r.data),
  update: (
    workspaceId: string,
    kbId: string,
    payload: { name?: string; description?: string; is_active?: boolean },
  ) =>
    api
      .patch<KnowledgeBase>(
        `/workspaces/${workspaceId}/knowledge-bases/${kbId}`,
        payload,
      )
      .then((r) => r.data),
  remove: (workspaceId: string, kbId: string) =>
    api.delete(`/workspaces/${workspaceId}/knowledge-bases/${kbId}`),
};

export const documentsApi = {
  list: (workspaceId: string) =>
    api
      .get<Document[]>(`/workspaces/${workspaceId}/documents`)
      .then((r) => r.data),
  upload: (workspaceId: string, knowledgeBaseId: string, file: File) => {
    const form = new FormData();
    form.append("knowledge_base_id", knowledgeBaseId);
    form.append("file", file);
    return api
      .post<Document>(`/workspaces/${workspaceId}/documents`, form)
      .then((r) => r.data);
  },
  remove: (workspaceId: string, documentId: string) =>
    api.delete(`/workspaces/${workspaceId}/documents/${documentId}`),
  retry: (workspaceId: string, documentId: string) =>
    api.post<Document>(`/workspaces/${workspaceId}/documents/${documentId}/retry`).then((r) => r.data),
};

export const modelsApi = {
  list: () => api.get<ModelInfo[]>("/models").then((r) => r.data),
};

export const githubApi = {
  installUrl: (workspaceId: string) =>
    api.get<{ url: string }>(`/workspaces/${workspaceId}/github/install`).then((r) => r.data.url),
  repositories: () =>
    api.get<GitHubRepositoryOption[]>("/github/repositories").then((r) => r.data),
  projects: (workspaceId: string) =>
    api.get<GitHubProject[]>(`/workspaces/${workspaceId}/github/projects`).then((r) => r.data),
  connect: (workspaceId: string, repository: GitHubRepositoryOption) =>
    api.post<GitHubProject>(`/workspaces/${workspaceId}/github/projects`, {
      installation_id: repository.installation_id,
      github_repo_id: repository.github_repo_id,
    }).then((r) => r.data),
  disconnect: (workspaceId: string, projectId: string) =>
    api.delete(`/workspaces/${workspaceId}/github/projects/${projectId}`),
  ask: (workspaceId: string, projectId: string, question: string) =>
    api.post<RepositoryAnswer>(`/workspaces/${workspaceId}/github/projects/${projectId}/ask`, { question }).then((r) => r.data),
  documentation: (workspaceId: string, projectId: string, instructions: string) =>
    api.post<RepositoryAnswer>(`/workspaces/${workspaceId}/github/projects/${projectId}/documentation`, { instructions }).then((r) => r.data),
  propose: (workspaceId: string, projectId: string, instruction: string) =>
    api.post<GitHubProposal>(`/workspaces/${workspaceId}/github/projects/${projectId}/proposals`, { instruction }).then((r) => r.data),
  approve: (workspaceId: string, projectId: string, proposalId: string) =>
    api.post<GitHubProposal>(`/workspaces/${workspaceId}/github/projects/${projectId}/proposals/${proposalId}/approve`, { confirmed: true }).then((r) => r.data),
};
