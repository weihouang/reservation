import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { initLiff, liff } from '../lib/liff';
import { supabase } from '../lib/supabase';
import type { LiffProfile, Member } from '../types';

interface AuthContextType {
  isReady: boolean;
  isLoggedIn: boolean;
  profile: LiffProfile | null;
  member: Member | null;
  login: () => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

const DEV_PROFILE: LiffProfile = {
  userId: 'dev-user-001',
  displayName: 'Dev User',
  pictureUrl: undefined,
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isReady, setIsReady] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [profile, setProfile] = useState<LiffProfile | null>(null);
  const [member, setMember] = useState<Member | null>(null);

  useEffect(() => {
    async function bootstrap() {
      const liffReady = await initLiff();

      if (liffReady) {
        if (!liff.isLoggedIn()) {
          // Only auto-redirect inside the LINE app.
          // External browsers (e.g. /admin, desktop testing) should not be hijacked.
          if (liff.isInClient()) {
            liff.login();
            return;
          }
        } else {
          const userProfile = await liff.getProfile();
          const liffProfile: LiffProfile = {
            userId: userProfile.userId,
            displayName: userProfile.displayName,
            pictureUrl: userProfile.pictureUrl,
          };
          setProfile(liffProfile);
          setIsLoggedIn(true);
          await upsertMember(liffProfile);
        }
      } else {
        // Dev mode without LIFF
        setProfile(DEV_PROFILE);
        setIsLoggedIn(true);
        await upsertMember(DEV_PROFILE);
      }

      setIsReady(true);
    }

    bootstrap();
  }, []);

  async function upsertMember(liffProfile: LiffProfile) {
    const { data, error } = await supabase
      .from('members')
      .upsert(
        {
          line_user_id: liffProfile.userId,
          display_name: liffProfile.displayName,
          picture_url: liffProfile.pictureUrl ?? null,
        },
        { onConflict: 'line_user_id' },
      )
      .select()
      .single();

    if (!error && data) {
      setMember(data);
    }
  }

  const login = () => {
    if (liff.isInClient()) return;
    liff.login();
  };

  const logout = () => {
    liff.logout();
    setIsLoggedIn(false);
    setProfile(null);
    setMember(null);
  };

  return (
    <AuthContext.Provider value={{ isReady, isLoggedIn, profile, member, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
