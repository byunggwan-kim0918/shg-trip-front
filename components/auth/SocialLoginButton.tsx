'use client';

import type { Provider } from '@/lib/auth/oauthConfig';
import KakaoIcon from '@/components/icons/KakaoIcon';
import GoogleIcon from '@/components/icons/GoogleIcon';
import NaverIcon from '@/components/icons/NaverIcon';

/** 네이버 초록을 채우면 CTA처럼 튀므로 브랜드 채움은 카카오만 쓰고 구글·네이버는 아이콘에만 브랜드 색을 둔다. */
const PROVIDER_STYLES: Record<Provider, {
  container: string;
  iconClass?: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = {
  KAKAO: {
    container: 'bg-[#FEE500] hover:bg-[#F5DC00] text-[#191600]',
    label: '카카오로 계속하기',
    icon: KakaoIcon,
  },
  GOOGLE: {
    container: 'border border-muted/55 hover:bg-surface-hover text-foreground',
    label: 'Google로 계속하기',
    icon: GoogleIcon,
  },
  NAVER: {
    container: 'border border-muted/55 hover:bg-surface-hover text-foreground',
    iconClass: 'text-[#03C75A]',
    label: '네이버로 계속하기',
    icon: NaverIcon,
  },
};

interface SocialLoginButtonProps {
  provider: Provider;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
}

export default function SocialLoginButton({ provider, onClick, disabled = false, loading = false }: SocialLoginButtonProps) {
  const style = PROVIDER_STYLES[provider];
  const Icon = style.icon;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-busy={loading}
      className={`
        flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2.5
        rounded-[10px] px-3 text-base font-[560] transition-colors disabled:cursor-default
        ${disabled && !loading ? 'opacity-50' : ''}
        ${style.container}
      `}
    >
      <Icon className={`h-[18px] w-[18px] shrink-0 ${style.iconClass ?? ''}`} />
      <span>{loading ? '연결 중…' : style.label}</span>
    </button>
  );
}
