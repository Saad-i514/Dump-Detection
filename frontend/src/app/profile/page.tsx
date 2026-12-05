import { AuthGuard } from "@/components/auth/AuthGuard";
import { ProfileContent } from "@/components/profile/ProfileContent";

export const instant = false;

export default function ProfilePage() {
  return (
    <AuthGuard requiredRole={null}>
      <ProfileContent />
    </AuthGuard>
  );
}
