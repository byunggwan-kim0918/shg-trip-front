import { create } from 'zustand';
import { checkSession } from '@/lib/auth/sessionCheck';
import type { Provider } from '@/lib/auth/oauthConfig';

export interface UserInfo {
  id: number;
  nickname: string | null;
  email: string;
  profileImage: string | null;
  provider: Provider | null;
  /** 로그인하지 않은 비회원 세션. 프로필·탈퇴가 없고 생성 횟수 한도가 있다. */
  guest?: boolean;
}

interface AuthState {
  user: UserInfo | null;
  isAuthenticated: boolean;
  logoutRedirecting: boolean;
}

interface AuthActions {
  fetchSession: () => Promise<void>;
}

export const useAuthStore = create<AuthState & AuthActions>((set, get) => ({
  user: null,
  isAuthenticated: false,
  logoutRedirecting: false,

  fetchSession: async () => {
    const before = get();
    if (before.logoutRedirecting) return;
    const session = await checkSession();
    if (session.phase === 'ready' && get() === before) {
      set({ user: session.user, isAuthenticated: session.user !== null });
    }
  },
}));
