import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Trash2 } from "lucide-react";
import { ThemePicker } from "@/components/ThemePicker";
import { ApiKeysSettings } from "@/components/ApiKeysSettings";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { getErrorMessage } from "@/lib/api";
import { authApi, usersApi } from "@/lib/services";

export function SettingsPage() {
  const { user, refreshUser, deleteAccount } = useAuth();
  const {
    fontScale,
    setFontScale,
    textColor,
    setTextColor,
    appearanceReady,
    appearanceLoading,
    appearanceSaving,
    appearanceError,
    retryAppearance,
  } = useTheme();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await usersApi.updateMe({ full_name: fullName });
      await refreshUser();
      setMessage("Profile updated.");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await authApi.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setMessage("Password changed.");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-enter settings-grid text-slate-950">
      <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-indigo-600">Personalize Suvyon</p><h2 className="mt-1 font-display text-2xl font-bold tracking-tight">Your account, your controls.</h2><p className="mt-2 text-sm text-slate-600">Manage appearance, profile details, and account security.</p></div>

      {message && (
        <div className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <div className="font-semibold">Appearance</div>
          <p className="mt-1 text-sm text-ink-500">
            Personalize the workspace and message text. Preferences are private to your account and follow you across devices.
          </p>
          {appearanceError && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              <span>{appearanceError}</span>
              <button type="button" className="btn-quiet !px-3 !py-1.5" onClick={retryAppearance}>
                Retry
              </button>
            </div>
          )}
          <p className="mt-2 text-xs text-ink-500" role="status">
            {appearanceLoading ? "Loading your preferences…" : appearanceSaving ? "Saving your preferences…" : appearanceReady ? "Your preferences are saved to your account." : ""}
          </p>
        </div>
        <fieldset disabled={!appearanceReady || appearanceLoading} className="space-y-5 disabled:opacity-60">
          <ThemePicker />
          <div className="appearance-controls">
            <label>
              <span className="flex items-center justify-between gap-3">
                <span className="font-semibold">Interface text size</span>
                <output>{Math.round(fontScale * 100)}%</output>
              </span>
              <input
                type="range"
                min="0.85"
                max="1.3"
                step="0.05"
                value={fontScale}
                onChange={(event) => setFontScale(Number(event.target.value))}
              />
              <span className="flex justify-between text-xs text-ink-500">
                <span>Compact</span><span>Comfortable</span><span>Large</span>
              </span>
            </label>
            <div className="appearance-color-control">
              <label className="font-semibold" htmlFor="custom-text-color">
                Text color
              </label>
              <div className="mt-2 flex items-center gap-3">
                <input
                  id="custom-text-color"
                  type="color"
                  value={textColor || "#172033"}
                  onChange={(event) => setTextColor(event.target.value)}
                  aria-label="Choose a custom text color"
                />
                <span className="text-sm text-ink-500">
                  {textColor || "Theme default"}
                </span>
                {textColor && (
                  <button
                    type="button"
                    className="btn-quiet !px-3 !py-1.5"
                    onClick={() => setTextColor("")}
                  >
                    Reset
                  </button>
                )}
              </div>
              <p className="mt-2 text-xs text-ink-500">
                Custom colors can reduce contrast on some surfaces.
              </p>
            </div>
          </div>
        </fieldset>
      </div>

      <ApiKeysSettings />

      <form className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4" onSubmit={saveProfile}>
        <div className="font-semibold">Profile</div>
        <div>
          <label className="label">Email</label>
          <input className="input" value={user?.email || ""} disabled />
        </div>
        <div>
          <label className="label">Full name</label>
          <input
            className="input"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
            minLength={2}
          />
        </div>
        <button className="btn-primary" disabled={saving}>
          Save profile
        </button>
      </form>

      <form className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4" onSubmit={changePassword}>
        <div className="font-semibold">Change password</div>
        <div>
          <label className="label">Current password</label>
          <input
            className="input"
            type="password"
            required
            minLength={8}
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
        </div>
        <div>
          <label className="label">New password</label>
          <input
            className="input"
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </div>
        <button className="btn-outline" disabled={saving}>
          Update password
        </button>
      </form>

      <section className="rounded-2xl border border-rose-200 bg-rose-50/60 p-6 shadow-sm">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700"><Trash2 size={18} /></span>
          <div>
            <div className="font-semibold text-rose-950">Delete my account</div>
            <p className="mt-1 text-sm leading-relaxed text-rose-800">Permanently erases your workspaces, conversations, agents, documents, GitHub projects, social identities, and account. This cannot be undone.</p>
          </div>
        </div>
        <label className="label mt-5 text-rose-900" htmlFor="delete-confirmation">Type DELETE to confirm</label>
        <div className="mt-1 flex flex-col gap-2 sm:flex-row">
          <input id="delete-confirmation" className="input border-rose-200" value={deleteConfirmation} onChange={(event) => setDeleteConfirmation(event.target.value)} placeholder="DELETE" autoComplete="off" />
          <button
            type="button"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-800 disabled:opacity-50"
            disabled={deleteConfirmation !== "DELETE" || deleting}
            onClick={async () => {
              if (!window.confirm("Permanently delete your Suvyon account and all linked data?")) return;
              setDeleting(true);
              setError("");
              try {
                await deleteAccount();
                navigate("/", { replace: true });
              } catch (err) {
                setError(getErrorMessage(err, "Account could not be deleted."));
                setDeleting(false);
              }
            }}
          >
            <Trash2 size={16} /> {deleting ? "Deleting…" : "Delete account permanently"}
          </button>
        </div>
      </section>
    </div>
  );
}
