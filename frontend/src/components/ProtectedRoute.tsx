import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";

export function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-mesh">
        <div className="panel px-6 py-4 text-sm text-ink-600">Loading workspace…</div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (
    !user.is_guest &&
    user.email_verification_required &&
    !user.is_verified
  ) {
    return <Navigate to="/verify-email" replace />;
  }

  return <Outlet />;
}
