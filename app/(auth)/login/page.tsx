import { Suspense } from 'react';
import Link from 'next/link';
import SocialLoginGroup from '@/components/auth/SocialLoginGroup';
import LoginErrorToast from '@/components/auth/LoginErrorToast';
import LoginReturnHint from '@/components/auth/LoginReturnHint';

export default function LoginPage() {
  return (
    <>
      <Suspense fallback={null}>
        <LoginErrorToast />
      </Suspense>
      <h1>SHG trip 로그인</h1>
      <LoginReturnHint />
      <div className="mt-9">
        <SocialLoginGroup />
      </div>
      <p className="mx-auto mt-6 text-center text-xs leading-[1.9] text-balance break-keep text-muted max-[480px]:max-w-[270px] [&_a]:text-text-2 [&_a]:underline [&_a]:underline-offset-[3px]">
        로그인하면 <Link href="/terms">이용약관</Link> 및 <Link href="/privacy">개인정보처리방침</Link>에 동의합니다.
      </p>
    </>
  );
}
