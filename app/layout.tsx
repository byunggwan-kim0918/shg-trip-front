import { homeShareImage } from '@/lib/sharePreview';
import { THEME_BOOT_SCRIPT } from '@/lib/themeBoot';
import type { Metadata, Viewport } from "next";
import { Geist_Mono } from "next/font/google";
import "./globals.css";
import ThemeInitializer from "@/components/layout/ThemeInitializer";

// Pretendard는 next/font/google에 없어 아래 CDN <link>로 불러온다(globals.css @theme이 --font-pretendard를 쓴다).
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const shareTitle = "SHG trip | 여행 일정 만들기";
const description = "AI와 대화하며 완성하는 맞춤 여행 플래너. 여행지와 취향을 이야기하면 날짜별 일정과 동선, 이동 시간, 예상 비용을 정리해 드려요.";

export const metadata: Metadata = {
  // 없으면 og:image가 빌드 환경 기준 http://localhost:3000으로 나간다.
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://myshgtrip.com"),
  title: "SHG trip · 여행 플래너",
  description,
  openGraph: {
    title: shareTitle,
    description,
    images: [homeShareImage],
    siteName: "SHG trip",
    type: "website",
    locale: "ko_KR",
  },
  twitter: { card: "summary_large_image", title: shareTitle, description, images: [homeShareImage] },
  // google-adsense-account는 public/ads.txt의 게시자 ID와 같아야 AdSense가 사이트 소유를 확인한다.
  verification: { other: {
    "naver-site-verification": "aad69b2112354204435c59619a34aa93b0c0ed31",
    "google-adsense-account": "ca-pub-3821802479755830",
  } },
};

/**
 * 없으면 다크 테마에서도 모바일 주소창이 흰색으로 남는다. 값은 globals.css --background와 같아야 한다.
 * meta는 .dark 클래스를 읽을 수 없어 OS 설정(media)으로 근사한다.
 */
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eef0f4" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0e12" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css"
        />
      </head>
      <body className={`${geistMono.variable} antialiased`}>
        <ThemeInitializer />
        {children}
      </body>
    </html>
  );
}
