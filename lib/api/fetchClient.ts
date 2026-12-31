import { useAuthStore } from '@/lib/stores/useAuthStore';

/** JWT는 BFF가 관리하고 401이면 서버가 refresh하므로 클라이언트는 Authorization 헤더·refresh를 다루지 않는다. */

let pendingLogout: Promise<void> | null = null;
let authRevision = 0;

export async function authFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const proxyUrl = toProxyUrl(url);
  const started = authRevision;
  const owner = useAuthStore.getState().user?.id;

  const res = await fetch(proxyUrl, {
    ...options,
    credentials: 'include',
  });

  // 이전 로그인에서 보낸 요청이나 이미 처리 중인 401이 새 세션을 종료하면 안 된다.
  if (res.status === 401 && owner === useAuthStore.getState().user?.id && started === authRevision) {
    // 비회원 세션이 만료되면 다시 불러 AuthGuard가 새 비회원 세션을 받게 한다. 로그인 화면으로 보내지 않는다.
    if (useAuthStore.getState().user?.guest) {
      authRevision++;
      window.location.reload();
    } else {
      await forceLogout();
    }
  }

  return res;
}

export function forceLogout(): Promise<void> {
  if (!pendingLogout) {
    authRevision++;
    pendingLogout = logout().finally(() => { pendingLogout = null; });
  }
  return pendingLogout;
}

async function logout() {
  const before = useAuthStore.getState();
  try {
    const response = await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      signal: AbortSignal.timeout(10000),
    });
    const { data } = await response.json();
    if (data?.localCleared !== true && !(response.ok && data?.success === true)) {
      throw new Error('Logout not confirmed');
    }
    if (useAuthStore.getState().user?.id !== before.user?.id) return;
    useAuthStore.setState({ user: null, isAuthenticated: false, logoutRedirecting: true });
    window.location.replace(response.ok && data.success ? '/login' : '/login?error=logout_unconfirmed');
  } catch {
    // 브라우저가 응답을 받지 못하면 HttpOnly 쿠키가 삭제됐다고 보장할 수 없다.
    window.alert('로그아웃을 확인할 수 없습니다. 연결을 확인한 뒤 다시 시도해 주세요.');
  }
}

/** /api/auth/는 이미 BFF 핸들러라 변환하지 않는다. */
function toProxyUrl(url: string): string {
  if (!url.startsWith('/')) return url;
  if (url.startsWith('/api/auth/')) return url;
  if (url.startsWith('/api/')) return url.replace(/^\/api\//, '/api/proxy/');
  return url;
}
