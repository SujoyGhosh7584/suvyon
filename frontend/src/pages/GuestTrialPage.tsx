import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowRight, Clock3, ShieldCheck } from "lucide-react";
import { AuthScreen } from "@/components/AuthScreen";
import { useAuth } from "@/context/AuthContext";
import { getErrorMessage } from "@/lib/api";

export function GuestTrialPage() {
  const { user, loading, beginGuestTrial } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);

  if (loading) {
    return <div className="auth-loading">Preparing your workspace…</div>;
  }
  if (user) return <Navigate to="/app" replace />;

  return (
    <AuthScreen
      title="A workspace, no strings attached."
      subtitle="Explore Suvyon with a private guest workspace. No email or password needed."
      footer={
        <>
          Want a workspace that lasts?{" "}
          <Link to="/register" className="font-semibold text-accent">
            Create an account
          </Link>
        </>
      }
    >
      <div className="guest-trial-details">
        <div>
          <Clock3 size={18} />
          <span><strong>24 hours maximum</strong><small>Your workspace expires after 24 hours, even if you stay active.</small></span>
        </div>
        <div>
          <ShieldCheck size={18} />
          <span><strong>Just for you</strong><small>End your session for immediate cleanup; closed sessions clear after about 10 minutes.</small></span>
        </div>
      </div>
      {error && <div className="auth-error" role="alert">{error}</div>}
      <button
        className="btn-primary mt-6 w-full py-3"
        disabled={starting}
        onClick={async () => {
          setStarting(true);
          setError("");
          try {
            await beginGuestTrial();
            navigate("/app", { replace: true });
          } catch (err) {
            setError(getErrorMessage(err, "We could not start a guest workspace. Please try again."));
          } finally {
            setStarting(false);
          }
        }}
      >
        {starting ? "Creating your private space…" : <>Start my guest trial <ArrowRight size={17} /></>}
      </button>
      <p className="mt-4 text-center text-xs leading-relaxed text-ink-500">
        No email, password, or OTP needed. Don’t add sensitive information; data clears when you end the session, shortly after you close the browser, or within 24 hours at the latest.
      </p>
    </AuthScreen>
  );
}
