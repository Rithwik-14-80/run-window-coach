import { useState } from "react";
import { Loader2, Send, MessageSquare } from "lucide-react";

export interface FollowUpMessage {
  role: "user" | "coach";
  text: string;
}

interface FollowUpBarProps {
  loading: boolean;
  messages: FollowUpMessage[];
  onAsk: (question: string) => void;
}

const SUGGESTIONS = [
  "Compare with 6 AM",
  "What if rain increases?",
  "How should I pace lap 1?",
];

export function FollowUpBar({ loading, messages, onAsk }: FollowUpBarProps) {
  const [question, setQuestion] = useState("");

  function submit(q: string) {
    const trimmed = q.trim();
    if (!trimmed || loading) return;
    onAsk(trimmed);
    setQuestion("");
  }

  return (
    <section className="card rounded-3xl p-5" aria-label="Ask your coach">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#A3E635]" />
          <span className="text-sm font-semibold text-white">Ask your coach</span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              disabled={loading}
              onClick={() => submit(s)}
              className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-xs font-medium text-slate-300 cursor-pointer transition-colors hover:border-[#A3E635]/40 hover:bg-white/[0.09] hover:text-white disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {messages.length > 0 && (
        <div className="mb-4 max-h-80 space-y-3 overflow-y-auto rounded-2xl border border-white/10 bg-black/30 p-3.5">
          {messages.map((msg, idx) => (
            <div
              key={`${msg.role}-${idx}`}
              className={msg.role === "user" ? "flex justify-end" : "flex justify-start"}
            >
              <div
                className={
                  msg.role === "user"
                    ? "max-w-[85%] rounded-2xl rounded-br-sm bg-[#A3E635] px-3.5 py-2 text-sm font-semibold text-[#0E1116]"
                    : "max-w-[92%] whitespace-pre-line rounded-2xl rounded-bl-sm border border-white/10 bg-white/[0.06] px-4 py-2.5 text-sm leading-relaxed text-slate-200"
                }
              >
                {msg.text}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 px-1 text-xs font-medium text-slate-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#A3E635]" />
              <span>Preparing reply…</span>
            </div>
          )}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(question);
        }}
        className="flex items-center gap-2.5"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about another hour, rain backup, or pacing advice…"
          className="input-box h-11 flex-1 rounded-xl px-4 text-sm placeholder:text-slate-500"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          aria-label="Send message"
          className="btn-accent flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-sm font-extrabold cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <>
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </>
          )}
        </button>
      </form>
    </section>
  );
}
