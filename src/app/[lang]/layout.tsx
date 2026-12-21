import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "../globals.css";
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Locale, i18n } from '@/i18n-config';

const inter = Inter({ subsets: ["latin"] });

const SITE_URL = "https://www.datasys.co.kr";
const SITE_NAME = "DATASYS";

const SITE_META = {
  ko: {
    title: "(주)데이터시스 | 오라클 DB 전문 유지보수 · AI 데이터 인프라",
    description:
      "오라클 데이터베이스 유지보수·성능 튜닝·마이그레이션·보안 컨설팅과 AI 데이터 인프라 구축을 제공하는 (주)데이터시스입니다. 자체 DB 모니터링 솔루션 DB_optimon으로 안정적인 운영을 지원합니다.",
    ogLocale: "ko_KR",
  },
  en: {
    title: "DATASYS | Oracle DB Maintenance & AI Data Infrastructure",
    description:
      "DATASYS provides Oracle database maintenance, performance tuning, migration, security consulting, and AI data infrastructure for enterprises.",
    ogLocale: "en_US",
  },
} as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  const meta = lang === "ko" ? SITE_META.ko : SITE_META.en;
  const canonical = `${SITE_URL}/${lang}`;

  return {
    metadataBase: new URL(SITE_URL),
    title: meta.title,
    description: meta.description,
    alternates: {
      canonical,
      languages: {
        ko: `${SITE_URL}/ko`,
        en: `${SITE_URL}/en`,
        "x-default": `${SITE_URL}/en`,
      },
    },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: meta.ogLocale,
      url: canonical,
      title: meta.title,
      description: meta.description,
      images: [
        {
          url: "/logo.png",
          width: 382,
          height: 101,
          alt: "DATASYS",
        },
      ],
    },
    twitter: {
      card: "summary",
      title: meta.title,
      description: meta.description,
      images: ["/logo.png"],
    },
  };
}

export async function generateStaticParams() {
  return i18n.locales.map((locale) => ({ lang: locale }));
}

export default async function RootLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;

  return (
    <html lang={lang} className="scroll-smooth">
      <body className={inter.className}>
        <div className="flex flex-col min-h-screen">
          <Navbar lang={lang as Locale} />
          <main className="flex-1">
            {children}
          </main>
          <Footer lang={lang as Locale} />
        </div>
      </body>
    </html>
  );
}
