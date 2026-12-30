import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  Check,
  FileText,
  GitBranch,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { BrandOrb } from "@/components/AIBackdrop";
import { GuestLink } from "@/components/GuestAuth";

const features = [
  {
    icon: FileText,
    label: "GROUNDED IN YOUR WORK",
    title: "Answers that know your files.",
    text: "Bring project documents into chat and get relevant sources alongside the response—not another disconnected upload pile.",
  },
  {
    icon: Bot,
    label: "AGENTS WITH A CLEAR TRAIL",
    title: "See what your agents are doing.",
    text: "Give a specialist a task, follow concise live activity, and inspect details only when you need them.",
  },
  {
    icon: GitBranch,
    label: "ROOM TO EXPLORE",
    title: "Try another direction safely.",
    text: "Branch a conversation to compare ideas without losing the original thread or project context.",
  },
  {
    icon: ShieldCheck,
    label: "YOU STAY IN CONTROL",
    title: "Choose the model. Approve the action.",
    text: "Select the model that fits your task, and keep sensitive actions behind an explicit approval step.",
  },
];

export function LandingPage() {
  return (
    <div className="landing-modern">
      <header className="landing-nav">
        <Link to="/" className="flex items-center gap-2.5 font-display text-xl font-bold">
          <BrandOrb compact />
          <span>suvyon</span>
          <span className="brand-tag hidden sm:inline">WORKSPACE</span>
        </Link>
        <nav className="flex items-center gap-3">
          <a href="#how-it-works" className="hidden text-sm text-slate-300 sm:block">
            How it works
          </a>
          <Link to="/login" className="landing-signin">
            Sign in
          </Link>
          <GuestLink to="/register" className="landing-cta">
            Create account <ArrowUpRight size={16} />
          </GuestLink>
        </nav>
      </header>

      <main>
        <section className="landing-hero landing-hero-refresh">
          <div className="landing-hero-copy">
            <div className="landing-eyebrow">
              <span />
              CHAT, KNOWLEDGE & AGENTS—CONNECTED
            </div>
            <h1>
              The whole project.
              <br />
              <em>One intelligent workspace.</em>
            </h1>
            <p className="landing-intro">
              Bring your conversations, project knowledge, and focused AI agents
              together. Explore an idea, see where the answer came from, and move
              from thinking to doing without losing context.
            </p>
            <div className="landing-actions">
              <Link to="/try" className="landing-cta landing-cta-large">
                Try Suvyon for 24 hours <ArrowRight size={18} />
              </Link>
              <GuestLink to="/register" className="landing-secondary-cta">
                Create your workspace
              </GuestLink>
            </div>
            <div className="landing-assurance">
              <span><Check size={14} /> No email to try</span>
              <span><Check size={14} /> Private guest workspace</span>
              <span><Check size={14} /> No setup required</span>
            </div>
          </div>

          <div className="landing-product-preview" aria-label="Suvyon product preview">
            <div className="product-preview-top">
              <div className="flex items-center gap-2">
                <BrandOrb compact />
                <span><strong>Launch research</strong><small>Product workspace</small></span>
              </div>
              <span className="preview-status"><span /> LIVE EXAMPLE</span>
            </div>
            <div className="product-preview-tabs">
              <span className="active"><MessageSquare size={14} /> Chat</span>
              <span><Bot size={14} /> Agents</span>
              <span><FileText size={14} /> Knowledge</span>
            </div>
            <div className="product-preview-question">
              <span>Turn my research into a clear launch plan.</span>
              <ArrowUpRight size={17} />
            </div>
            <div className="product-preview-answer">
              <span className="answer-icon"><Sparkles size={16} /></span>
              <div>
                <strong>A plan built from your context</strong>
                <p>Start with the audience, compare the strongest opportunity, then shape your next steps.</p>
              </div>
            </div>
            <div className="product-preview-source">
              <FileText size={15} />
              <span><strong>Market research.pdf</strong><small>Source used in this answer</small></span>
              <Check size={14} />
            </div>
            <div className="product-preview-agent">
              <div className="agent-preview-icon"><Bot size={16} /></div>
              <div className="min-w-0 flex-1">
                <strong>Research agent</strong>
                <p><span /> Comparing 3 opportunities</p>
              </div>
              <span className="agent-preview-live"><Zap size={12} /> working</span>
            </div>
            <div className="product-preview-branch">
              <GitBranch size={15} />
              <span>Explore a second strategy without losing this one.</span>
              <ArrowRight size={14} />
            </div>
          </div>
        </section>

        <section className="landing-proof" aria-label="Suvyon capabilities">
          <span>ONE CONNECTED FLOW</span>
          <div><MessageSquare size={16} /> Ask</div><ArrowRight size={14} />
          <div><FileText size={16} /> Ground</div><ArrowRight size={14} />
          <div><Bot size={16} /> Act</div><ArrowRight size={14} />
          <div><GitBranch size={16} /> Explore</div>
        </section>

        <section id="how-it-works" className="landing-features landing-features-refresh">
          <div className="landing-section-heading">
            <div>
              <p className="landing-eyebrow"><span /> BUILT FOR THE WAY IDEAS GROW</p>
              <h2>Less context switching.<br /><em>More meaningful progress.</em></h2>
            </div>
            <p>Not another blank chat window. Suvyon keeps the tools around your thinking connected.</p>
          </div>
          <div className="landing-feature-grid landing-feature-grid-refresh">
            {features.map(({ icon: Icon, label, title, text }, index) => (
              <article key={label}>
                <div className="landing-feature-icon"><Icon size={20} /></div>
                <span className="landing-feature-index">0{index + 1}</span>
                <p className="landing-feature-label">{label}</p>
                <h3>{title}</h3>
                <p className="landing-feature-copy">{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-final-cta">
          <div>
            <p className="landing-eyebrow"><span /> YOUR NEXT IDEA STARTS HERE</p>
            <h2>Make room for what’s next.</h2>
            <p>Step into a private workspace and see how your ideas move when everything is connected.</p>
          </div>
          <Link to="/try" className="landing-cta landing-cta-large">
            Explore without signing up <ArrowRight size={18} />
          </Link>
        </section>
      </main>

      <footer className="landing-footer">
        <span>© {new Date().getFullYear()} Suvyon</span>
        <span>Your conversations. Your context. Your direction.</span>
        <Link to="/login">Open your workspace ↗</Link>
      </footer>
    </div>
  );
}
