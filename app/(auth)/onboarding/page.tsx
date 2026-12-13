'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/stores';
import { consumeReturnTo } from '@/lib/auth/returnTo';
import { ROUTES } from '@/lib/routes';

export default function OnboardingPage() {
  const router = useRouter();
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const user = useAuthStore((s) => s.user);
  const fetchSession = useAuthStore((s) => s.fetchSession);

  useEffect(() => {
    fetchSession();
  }, [fetchSession]);

  useEffect(() => {
    if (user?.nickname) {
      router.replace(consumeReturnTo() ?? ROUTES.trips);
    }
  }, [user, router]);

  const isValid = nickname.trim().length >= 2 && nickname.trim().length <= 20;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isValid) {
      setError('닉네임은 2~20자로 입력해주세요.');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      const res = await fetch('/api/proxy/users/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ nickname: nickname.trim() }),
      });

      if (!res.ok) {
        const data = await res.json();
        setError(data.error?.message || '프로필 설정에 실패했습니다.');
        return;
      }

      router.replace(consumeReturnTo() ?? ROUTES.trips);
    } catch {
      setError('네트워크 오류가 발생했습니다.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <h1>닉네임 설정</h1>
      <form onSubmit={handleSubmit} className="mt-9 flex flex-col gap-4">
        <div>
          <label htmlFor="nickname" className="mb-2 block text-sm text-text-2">닉네임 (2~20자)</label>
          <input
            id="nickname"
            autoComplete="nickname"
            aria-invalid={!!error}
            aria-describedby={error ? 'nickname-error' : undefined}
            type="text"
            value={nickname}
            onChange={(e) => {
              setNickname(e.target.value);
              setError('');
            }}
            placeholder="사용할 닉네임을 입력해 주세요"
            maxLength={20}
            className="min-h-[52px] w-full rounded-[10px] border border-muted/55 px-4 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/10 text-base transition-[border-color,box-shadow] bg-card-bg text-foreground placeholder:text-muted-2"
          />
          {error && (
            <p id="nickname-error" role="alert" className="mt-2 text-sm text-danger">{error}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={!isValid || isSubmitting}
          className="min-h-[52px] w-full cursor-pointer rounded-[10px] bg-accent text-base font-semibold text-accent-fg transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-surface-3 disabled:text-muted"
        >
          {isSubmitting ? '저장 중…' : '시작하기'}
        </button>
      </form>
    </>
  );
}
