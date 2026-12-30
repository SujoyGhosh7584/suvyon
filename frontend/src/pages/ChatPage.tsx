import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Edit2,
  Menu,
  Plus,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { MessageContent } from "@/components/MessageContent";
import { ChatAttachments } from "@/components/ChatAttachments";
import { ConversationUniverses } from "@/components/ConversationUniverses";
import { ConversationSourceMessage } from "@/components/ConversationSourceMessage";
import { KnowledgeScopePicker } from "@/components/KnowledgeScopePicker";
import { StatusBubble } from "@/components/StatusBubble";
import { getErrorMessage } from "@/lib/api";
import { sendOnEnter } from "@/lib/keyboard";
import { splitProvenance } from "@/lib/messageFormat";
import { conversationsApi, knowledgeApi, modelsApi } from "@/lib/services";
import type { Message } from "@/types/api";
import { cn } from "@/lib/utils";

export function ChatPage() {
  const { workspaceId = "", conversationId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const bottomRef = useRef<HTMLDivElement>(null);
  const streamTargetRef = useRef<string | null>(conversationId || null);

  const [content, setContent] = useState("");
  const [provider, setProvider] = useState("");
  const [model, setModel] = useState("");
  const [mode, setMode] = useState<"auto" | "chat" | "rag" | "web">("auto");
  const [knowledgeBaseIds, setKnowledgeBaseIds] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const [optimistic, setOptimistic] = useState<Message[]>([]);
  const [streamedContent, setStreamedContent] = useState("");
  const [streamStatus, setStreamStatus] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(true);
  const [showControls, setShowControls] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");

  const { data: conversations = [] } = useQuery({
    queryKey: ["conversations", workspaceId],
    queryFn: () => conversationsApi.list(workspaceId),
  });
  const { data: messages = [], isLoading: messagesLoading } = useQuery({
    queryKey: ["messages", workspaceId, conversationId],
    queryFn: () => conversationsApi.messages(workspaceId, conversationId!),
    enabled: !!conversationId,
  });
  const { data: models = [] } = useQuery({
    queryKey: ["models"],
    queryFn: modelsApi.list,
  });
  const { data: knowledgeBases = [] } = useQuery({
    queryKey: ["knowledge-bases", workspaceId],
    queryFn: () => knowledgeApi.list(workspaceId),
  });

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === conversationId),
    [conversations, conversationId],
  );

  const providers = useMemo(
    () => Array.from(new Set(models.map((m) => m.provider))),
    [models],
  );
  const providerModels = models.filter((m) => !provider || m.provider === provider);

  useEffect(() => {
    streamTargetRef.current = conversationId || null;
    setOptimistic([]);
    setKnowledgeBaseIds(null);
    setStreamedContent("");
    setStreamStatus("");
  }, [conversationId]);

  useEffect(() => {
    if (!conversationId || !activeConversation) return;
    setProvider(activeConversation.provider || "");
    setModel(activeConversation.model || "");
  }, [
    conversationId,
    activeConversation?.id,
    activeConversation?.provider,
    activeConversation?.model,
  ]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, optimistic, streamedContent]);

  const createConversation = useMutation({
    mutationFn: () =>
      conversationsApi.create(workspaceId, {
        title: "New chat",
        provider: provider || null,
        model: model || null,
      }),
    onSuccess: (c) => {
      queryClient.invalidateQueries({ queryKey: ["conversations", workspaceId] });
      navigate(`/app/w/${workspaceId}/chat/${c.id}`);
    },
  });

  const renameConversation = useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) =>
      conversationsApi.update(workspaceId, id, { title }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["conversations", workspaceId] });
      setEditingId(null);
    },
    onError: (err) => {
      setError(getErrorMessage(err));
    },
  });

  const sendMessage = useMutation({
    mutationFn: async () => {
      if (!conversationId) throw new Error("Select a conversation first.");
      const text = content.trim();
      if (!text) throw new Error("Message cannot be empty.");
      setContent("");
      setStreamedContent("");
      setStreamStatus("Preparing your response…");
      setOptimistic((prev) => [
        ...prev,
        {
          id: `temp-${Date.now()}`,
          conversation_id: conversationId,
          role: "user",
          content: text,
          provider: null,
          model: null,
          prompt_tokens: null,
          completion_tokens: null,
          is_edited: false,
        },
      ]);
      return conversationsApi.streamMessage(workspaceId, conversationId, {
        content: text,
        provider: provider || null,
        model: model || null,
        knowledge_base_ids: knowledgeBaseIds,
        mode: mode === "auto" ? null : mode,
      }, (chunk) => {
        if (streamTargetRef.current === conversationId) {
          setStreamedContent((current) => current + chunk);
        }
      }, (status) => {
        if (streamTargetRef.current === conversationId) setStreamStatus(status);
      });
    },
    onSuccess: () => {
      setOptimistic([]);
      setStreamedContent("");
      setStreamStatus("");
      queryClient.invalidateQueries({
        queryKey: ["messages", workspaceId, conversationId],
      });
      queryClient.invalidateQueries({
        queryKey: ["conversations", workspaceId],
      });
    },
    onError: (err) => {
      setOptimistic([]);
      setStreamedContent("");
      setStreamStatus("");
      setError(getErrorMessage(err));
    },
  });

  const deleteConversation = useMutation({
    mutationFn: (id: string) => conversationsApi.remove(workspaceId, id),
    onSuccess: (_, id) => {
      queryClient.setQueryData(
        ["conversations", workspaceId],
        conversations.filter((item) => item.id !== id),
      );
      queryClient.invalidateQueries({ queryKey: ["conversations", workspaceId] });
      if (id === conversationId) navigate(`/app/w/${workspaceId}/chat`);
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  const visibleMessages = [...messages, ...optimistic];

  function startRename(id: string, currentTitle: string) {
    setEditingId(id);
    setEditingTitle(currentTitle);
  }

  function handleSaveRename(id: string) {
    const trimmed = editingTitle.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    renameConversation.mutate({ id, title: trimmed });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!conversationId) {
      const created = await createConversation.mutateAsync();
      navigate(`/app/w/${workspaceId}/chat/${created.id}`);
      const text = content.trim();
      if (!text) return;
      setContent("");
      setIsSending(true);
      streamTargetRef.current = created.id;
      setStreamedContent("");
      setStreamStatus("Preparing your response…");
      try {
        setOptimistic([{
          id: `temp-${Date.now()}`,
          conversation_id: created.id,
          role: "user",
          content: text,
          provider: null,
          model: null,
          prompt_tokens: null,
          completion_tokens: null,
          is_edited: false,
        }]);
        await conversationsApi.streamMessage(workspaceId, created.id, {
          content: text,
          provider: provider || null,
          model: model || null,
          knowledge_base_ids: knowledgeBaseIds,
          mode: mode === "auto" ? null : mode,
        }, (chunk) => {
          if (streamTargetRef.current === created.id) {
            setStreamedContent((current) => current + chunk);
          }
        }, (status) => {
          if (streamTargetRef.current === created.id) setStreamStatus(status);
        });
        setOptimistic([]);
        setStreamedContent("");
        setStreamStatus("");
        queryClient.invalidateQueries({
          queryKey: ["messages", workspaceId, created.id],
        });
        queryClient.invalidateQueries({
          queryKey: ["conversations", workspaceId],
        });
      } catch (err) {
        setOptimistic([]);
        setStreamedContent("");
        setStreamStatus("");
        setError(getErrorMessage(err));
      } finally {
        setIsSending(false);
      }
      return;
    }
    sendMessage.mutate();
  }

  return (
    <div className={cn("chat-workbench flex h-full min-h-0 text-slate-950 transition-[gap] duration-300", isSidebarCollapsed ? "gap-0" : "gap-3")}>
      <aside
        className={cn(
          "chat-history-sidebar relative flex shrink-0 flex-col overflow-hidden rounded-3xl border border-slate-200 text-slate-950 shadow-sm transition-all duration-300",
          isSidebarCollapsed ? "w-0 -translate-x-4 border-0 opacity-0" : "w-72 translate-x-0 opacity-100",
        )}
      >
        <div className="flex items-center justify-between border-b border-slate-200 p-3">
          <div className="flex min-w-0 items-center gap-2"><button type="button" className="sidebar-toggle" onClick={() => setIsSidebarCollapsed(true)} title="Close chat history" aria-label="Close chat history"><Menu size={18} /></button><div className="min-w-0 px-1"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-indigo-600">History</p><div className="truncate font-display font-bold">Conversations</div></div></div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950 text-white"
              onClick={() => createConversation.mutate()}
              title="New chat"
            >
              <Plus size={16} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {conversations.map((c) => (
              <div
                key={c.id}
                className={cn(
                  "group mb-1 flex items-center gap-1 rounded-2xl px-2 py-2 text-sm",
                  c.id === conversationId ? "bg-indigo-50 text-indigo-950 ring-1 ring-indigo-100" : "text-slate-700 hover:bg-slate-50",
                )}
              >
                {editingId === c.id ? (
                  <div className="flex flex-1 items-center gap-1">
                    <input
                      type="text"
                      className="w-full rounded border border-ink-300 bg-white px-2 py-0.5 text-xs text-ink-900 focus:outline-none"
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSaveRename(c.id);
                        if (e.key === "Escape") setEditingId(null);
                      }}
                      autoFocus
                    />
                    <button
                      type="button"
                      className="p-1 text-green-600 hover:text-green-800"
                      onClick={() => handleSaveRename(c.id)}
                    >
                      <Check size={14} />
                    </button>
                    <button
                      type="button"
                      className="p-1 text-red-500 hover:text-red-700"
                      onClick={() => setEditingId(null)}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <>
                    <Link
                      to={`/app/w/${workspaceId}/chat/${c.id}`}
                      className="min-w-0 flex-1 truncate"
                    >
                      {c.title}
                    </Link>
                    <button
                      type="button"
                      className={cn(
                        "rounded-lg p-1 opacity-70 transition hover:opacity-100",
                        "hover:bg-slate-100",
                      )}
                      title="Rename chat"
                      onClick={() => startRename(c.id, c.title)}
                    >
                      <Edit2 size={13} />
                    </button>
                    <button
                      type="button"
                      className={cn(
                        "rounded-lg p-1 opacity-70 transition hover:opacity-100",
                        "hover:bg-slate-100",
                      )}
                      title="Delete chat"
                      onClick={() => {
                        if (window.confirm(`Delete “${c.title}”? This cannot be undone.`)) {
                          setError("");
                          deleteConversation.mutate(c.id);
                        }
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </>
                )}
              </div>
            ))}
          {conversations.length === 0 && (
            <p className="px-2 py-4 text-sm text-slate-500">No conversations yet.</p>
          )}
        </div>
      </aside>

      <section className="chat-panel flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="chat-panel-header flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 backdrop-blur-xl md:px-4">
          <div className="flex items-center gap-2">
            {isSidebarCollapsed && <button type="button" className="sidebar-toggle" onClick={() => setIsSidebarCollapsed(false)} title="Open chat history" aria-label="Open chat history"><Menu size={18} /></button>}
            {activeConversation && editingId !== activeConversation.id ? (
              <div className="flex items-center gap-2">
                <span className="font-semibold text-ink-900 max-w-[200px] truncate">
                  {activeConversation.title}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    startRename(activeConversation.id, activeConversation.title)
                  }
                  className="text-ink-400 hover:text-ink-700 transition"
                  title="Rename title"
                >
                  <Edit2 size={14} />
                </button>
              </div>
            ) : activeConversation && editingId === activeConversation.id ? (
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  className="rounded border border-ink-300 bg-white px-2 py-1 text-sm font-semibold text-ink-900 focus:outline-none"
                  value={editingTitle}
                  onChange={(e) => setEditingTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSaveRename(activeConversation.id);
                    if (e.key === "Escape") setEditingId(null);
                  }}
                  autoFocus
                />
                <button
                  type="button"
                  className="p-1 text-green-600 hover:text-green-800"
                  onClick={() => handleSaveRename(activeConversation.id)}
                >
                  <Check size={16} />
                </button>
                <button
                  type="button"
                  className="p-1 text-red-500 hover:text-red-700"
                  onClick={() => setEditingId(null)}
                >
                  <X size={16} />
                </button>
              </div>
            ) : null}
          </div>

          <div className="relative flex min-w-0 flex-wrap items-center justify-end gap-2">
            {activeConversation && <ConversationUniverses key={activeConversation.id} workspaceId={workspaceId} conversation={activeConversation} conversations={conversations} messages={messages} provider={provider} model={model} disabled={messagesLoading || sendMessage.isPending || isSending} />}
            <button type="button" className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50" onClick={() => setShowControls((value) => !value)}>
              <SlidersHorizontal size={14} /> {mode === "auto" ? "Auto intelligence" : mode === "rag" ? "Knowledge mode" : mode === "web" ? "Web mode" : "General chat"}
            </button>
            {conversationId && <button type="button" className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50" onClick={() => createConversation.mutate()} title="New chat" aria-label="New chat"><Plus size={16} /></button>}
            {showControls && <div className="absolute right-0 top-full z-20 mt-2 grid w-[290px] gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl">
            <select
              className="input max-w-[150px] text-xs py-1.5"
              value={provider}
              onChange={(e) => {
                setError("");
                const nextProvider = e.target.value;
                setProvider(nextProvider);
                const first = models.find((m) =>
                  nextProvider ? m.provider === nextProvider : true,
                );
                setModel(nextProvider && first ? first.model_id : "");
              }}
            >
              <option value="">Auto provider</option>
              {provider && !providers.includes(provider) && <option value={provider}>{provider} ? unavailable</option>}
              {providers.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <select
              className="input max-w-[200px] text-xs py-1.5"
              value={model}
              onChange={(e) => {
                setError("");
                const selModel = e.target.value;
                setModel(selModel);
                if (selModel && !provider) {
                  const found = models.find((m) => m.model_id === selModel);
                  if (found) setProvider(found.provider);
                }
              }}
            >
              <option value="">Default model</option>
              {model && !providerModels.some((m) => m.model_id === model) && <option value={model}>{model} ? unavailable</option>}
              {providerModels.map((m) => (
                <option key={`${m.provider}-${m.model_id}`} value={m.model_id}>
                  {m.display_name} ({m.provider})
                </option>
              ))}
            </select>
            <select
              className="input max-w-[130px] text-xs py-1.5"
              value={mode}
              onChange={(e) => setMode(e.target.value as "auto" | "chat" | "rag" | "web")}
            >
              <option value="auto">Auto</option>
              <option value="chat">General</option>
              <option value="rag">RAG</option>
              <option value="web">Web</option>
            </select>
            </div>}
          </div>
        </div>

        <div className="chat-transcript flex-1 space-y-5 overflow-y-auto p-5">
          {!conversationId && (
            <div className="flex h-full items-center justify-center">
              <div className="max-w-2xl text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl bg-violet-100 text-violet-700"><Sparkles size={24} /></div>
                <h2 className="mt-4 font-display text-2xl font-bold text-ink-950">What would you like to accomplish?</h2>
                <p className="mt-2 text-sm text-ink-500">Suvyon can combine conversation, workspace documents, and current web information.</p>
                <div className="mt-5 grid gap-2 text-left sm:grid-cols-2">
                  {["Summarize my project documents", "Research a company for an interview", "Compare two options with evidence", "Turn my notes into an action plan"].map((prompt) => (
                    <button key={prompt} type="button" className="rounded-2xl border border-violet-100 bg-violet-50/70 px-4 py-3 text-sm font-medium text-ink-800 hover:border-violet-300 hover:bg-violet-50" onClick={() => setContent(prompt)}>
                      {prompt}
                    </button>
                  ))}
                </div>
                <button className="btn-primary mt-5" type="button" onClick={() => createConversation.mutate()}><Plus size={16} /> Start a chat</button>
              </div>
            </div>
          )}
          {conversationId && !messagesLoading && visibleMessages.length === 0 && (
            <div className="mx-auto mt-10 max-w-xl text-center">
              <h2 className="font-display text-2xl font-bold text-ink-950">Start with a clear goal</h2>
              <p className="mt-2 text-sm text-ink-500">Ask a question, select a knowledge base, or switch to Web for current information.</p>
            </div>
          )}
          {conversationId && messagesLoading && (
            <div className="text-sm text-ink-500">Loading messages…</div>
          )}
          {visibleMessages.map((m) => (
            <div
              key={m.id}
              className={cn(
                "message-bubble rounded-2xl px-4 py-3 text-sm leading-relaxed",
                m.role === "user"
                  ? "message-bubble-user ml-auto bg-violet-600 text-white"
                  : "message-bubble-assistant text-ink-900",
              )}
            >
              {m.role === "assistant" ? (
                (() => {
                  const { body, provenance } = splitProvenance(m.content);
                  return (
                    <MessageContent
                      content={provenance ? `${body}\n\n${provenance}` : body}
                    />
                  );
                })()
              ) : (
                <ConversationSourceMessage content={m.content} />
              )}
            </div>
          ))}
          {(sendMessage.isPending || isSending) && streamedContent && (
            <div className="message-bubble message-bubble-assistant text-sm leading-relaxed text-ink-900">
              <MessageContent content={streamedContent} />
            </div>
          )}
          {(sendMessage.isPending || isSending) && !streamedContent && (
            <StatusBubble
              active
              steps={[streamStatus || "Thinking…"]}
            />
          )}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={onSubmit} className="chat-composer border-t p-4">
          {error && (
            <div className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}
          <div className="flex items-end gap-2">
            {conversationId && <ChatAttachments workspaceId={workspaceId} conversationId={conversationId} />}
            {(mode === "rag" || mode === "auto") && (
              <KnowledgeScopePicker knowledgeBases={knowledgeBases} value={knowledgeBaseIds} onChange={setKnowledgeBaseIds} />
            )}
            <textarea
              className="input min-h-[52px] min-w-0 flex-1 resize-none"
              placeholder="Ask about your docs, the web, or anything else…"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              onKeyDown={sendOnEnter}
            />
            <button
              className="btn-primary px-4"
              type="submit"
              disabled={
                sendMessage.isPending ||
                createConversation.isPending ||
                isSending ||
                !content.trim()
              }
            >
              <Send size={16} />
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
