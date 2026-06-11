import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface AuthState {
  loading: boolean;
  userId: string | null;
  email: string | null;
  isAdmin: boolean;
}

export function useAuthState(): AuthState {
  const [state, setState] = useState<AuthState>({
    loading: true,
    userId: null,
    email: null,
    isAdmin: false,
  });

  useEffect(() => {
    let mounted = true;

    const refresh = (userId: string | null, email: string | null) => {
      if (!mounted) return;
      // All authenticated users of this dashboard are admins.
      setState({ loading: false, userId, email, isAdmin: !!userId });
    };

    supabase.auth.getUser().then(({ data }) => {
      refresh(data.user?.id ?? null, data.user?.email ?? null);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      refresh(session?.user?.id ?? null, session?.user?.email ?? null);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return state;
}
