import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AuthScreen } from "@/components/AuthScreen";
import { SignedInNotice } from "@/components/GuestAuth";
import { useAuth } from "@/context/AuthContext";
import { getErrorMessage } from "@/lib/api";
import { PasswordField } from "@/components/PasswordField";

export function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailOtp, setEmailOtp] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  return (
    <AuthScreen
      title="Create your workspace"
      subtitle="Set up an account to chat, run agents, and upload knowledge."
      showGuestTrial
      footer={
        <>
          Already registered?{" "}
          <Link to="/login" className="font-semibold text-accent">
            Sign in
          </Link>
        </>
      }
    >
      <SignedInNotice intent="register" />
      {!user && (
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setSubmitting(true);
          setError("");
          try {
            const created = await register(fullName, email, password, emailOtp);
            if (created.email_verification_required && !created.is_verified) {
              navigate(`/verify-email?email=${encodeURIComponent(email)}`);
            } else {
              navigate("/app", { replace: true });
            }
          } catch (err) {
            setError(getErrorMessage(err, "Registration failed."));
          } finally {
            setSubmitting(false);
          }
        }}
      >
        <div>
          <label className="label" htmlFor="fullName">
            Full name
          </label>
          <input
            id="fullName"
            className="input"
            required
            minLength={2}
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            className="input"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <PasswordField id="password" label="Password" value={password} onChange={setPassword} autoComplete="new-password" showStrength />
        <label className="auth-otp-choice">
          <input
            type="checkbox"
            checked={emailOtp}
            onChange={(event) => setEmailOtp(event.target.checked)}
          />
          <span>
            <strong>Verify my email with a one-time code</strong>
            <small>Optional. Leave unchecked to sign up without email verification.</small>
          </span>
        </label>
        {error && (
          <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
        )}
        <button className="btn-primary w-full py-3" disabled={submitting || password.length < 8}>
          {submitting ? "Creating…" : "Create account"}
        </button>
      </form>
      )}
    </AuthScreen>
  );
}
