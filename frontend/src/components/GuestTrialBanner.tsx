import { Link } from "react-router-dom";
import { Clock3 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";

export function GuestTrialBanner({ compact = false }: { compact?: boolean }) {
  const { user } = useAuth();
  if (!user?.is_guest) return null;

  const hoursLeft = user.guest_expires_at
    ? Math.max(0, Math.ceil((Date.parse(user.guest_expires_at) - Date.now()) / 3_600_000))
    : 0;

  return (
    <div className={cn("guest-trial-banner", compact && "guest-trial-banner-compact")}>
      <Clock3 size={15} />
      <span>
        {hoursLeft > 0 ? `${hoursLeft}h guest trial` : "Guest trial ending"}
        {!compact && " · data clears when ended, shortly after browser close, or at 24h"}
      </span>
      <Link to="/register">Create account</Link>
    </div>
  );
}
