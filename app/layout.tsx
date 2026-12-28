import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { DM_Sans, Playfair_Display } from "next/font/google";
import "./globals.css";
import "./tools/tools.css";

const dmSans = DM_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap", variable: "--font-dm-sans" });
const playfair = Playfair_Display({ subsets: ["latin"], weight: ["500", "600"], style: ["normal", "italic"], display: "swap", variable: "--font-playfair" });

const siteUrl = "https://www.creativerizz.in";
const personUrl = `${siteUrl}/#person`;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Rizwan Khan – UI/UX & Graphic Designer | CreativeRizz",
    template: "%s | Rizwan Khan",
  },
  description:
    "Explore CreativeRizz, the portfolio of Rizwan Khan, a UI/UX and graphic designer in Jaipur, India, specializing in digital products, branding and web design.",
  applicationName: "CreativeRizz",
  icons: {
    icon: [
      { url: "/favicon/favicon.ico", sizes: "any" },
      { url: "/favicon/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon/favicon-32x32.png", sizes: "32x32", type: "image/png" },
    ],
    shortcut: "/favicon/favicon.ico",
    apple: [{ url: "/favicon/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  manifest: "/favicon/site.webmanifest",
  creator: "Rizwan Khan",
  publisher: "Rizwan Khan",
  category: "Design",
  alternates: {
    canonical: "/",
  },
  keywords: [
    "CreativeRizz",
    "Rizwan Khan designer",
    "UI UX designer Jaipur",
    "graphic designer Jaipur",
    "freelance graphic designer India",
    "freelance UI UX designer India",
    "UI/UX designer portfolio",
    "UI/UX designer India",
    "graphic designer portfolio",
    "graphic designer India",
    "web designer portfolio",
    "visual designer portfolio",
    "brand identity design",
    "freelance UI/UX designer",
  ],
  openGraph: {
    title: "Rizwan Khan – UI/UX & Graphic Designer | CreativeRizz",
    description:
      "Explore UI/UX, graphic and web design by Rizwan Khan at CreativeRizz. View selected projects and discuss a design project.",
    url: siteUrl,
    siteName: "CreativeRizz",
    locale: "en_IN",
    type: "website",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "CreativeRizz — Rizwan Khan, UI/UX, graphic and web designer" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Rizwan Khan – UI/UX & Graphic Designer | CreativeRizz",
    description:
      "UI/UX, graphic and web design portfolio by Rizwan Khan. Explore CreativeRizz projects and get in touch.",
    images: ["/twitter-image"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Person",
      "@id": personUrl,
      name: "Rizwan Khan",
      url: siteUrl,
      image: {
        "@type": "ImageObject",
        url: `${siteUrl}/portrait.png`,
      },
      jobTitle: "UI/UX, Graphic & Web Designer",
      description:
        "Rizwan Khan is a UI/UX and graphic designer with over four years of experience in digital products, brand identity, campaign design and responsive websites.",
      knowsAbout: [
        "User experience design",
        "User interface design",
        "Graphic design",
        "Visual communication",
        "Brand identity design",
        "Web design",
        "Responsive web design",
        "UI/UX design in Jaipur",
        "Graphic design in Jaipur",
        "Fintech design",
      ],
      sameAs: [
        "https://www.linkedin.com/in/rizwan-khan-44771826b/",
        "https://www.behance.net/creativeriz01",
        "https://in.pinterest.com/Creative___Rizz/",
      ],
    },
    {
      "@type": "Brand",
      "@id": `${siteUrl}/#brand`,
      name: "CreativeRizz",
      url: siteUrl,
      logo: `${siteUrl}/Logo.svg`,
      description:
        "CreativeRizz is the design portfolio and creative brand of Jaipur-based UI/UX and graphic designer Rizwan Khan.",
    },
    {
      "@type": "WebSite",
      "@id": `${siteUrl}/#website`,
      name: "CreativeRizz",
      alternateName: "Rizwan Khan Design Portfolio",
      url: siteUrl,
      inLanguage: "en-IN",
      author: { "@id": personUrl },
      publisher: { "@id": personUrl },
      about: { "@id": personUrl },
    },
    {
      "@type": "WebPage",
      "@id": `${siteUrl}/#webpage`,
      url: siteUrl,
      name: "Rizwan Khan – UI/UX & Graphic Designer | CreativeRizz",
      isPartOf: { "@id": `${siteUrl}/#website` },
      about: { "@id": personUrl },
      mainEntity: { "@id": personUrl },
      inLanguage: "en-IN",
    },
    {
      "@type": "Service",
      "@id": `${siteUrl}/#ui-ux-design`,
      name: "UI/UX Design",
      serviceType: "User interface and user experience design",
      description:
        "Research-led interface design and intuitive digital product experiences.",
      provider: { "@id": personUrl },
      brand: { "@id": `${siteUrl}/#brand` },
      areaServed: ["India", "Worldwide"],
    },
    {
      "@type": "Service",
      "@id": `${siteUrl}/#graphic-design`,
      name: "Graphic Design",
      serviceType: "Graphic and visual communication design",
      description:
        "Brand visuals, campaign creatives, social media graphics and marketing design.",
      provider: { "@id": personUrl },
      brand: { "@id": `${siteUrl}/#brand` },
      areaServed: ["India", "Worldwide"],
    },
    {
      "@type": "Service",
      "@id": `${siteUrl}/#web-design`,
      name: "Web Design",
      serviceType: "Responsive website and landing page design",
      description:
        "Responsive website experiences and landing pages for businesses and teams.",
      provider: { "@id": personUrl },
      brand: { "@id": `${siteUrl}/#brand` },
      areaServed: ["India", "Worldwide"],
    },
    {
      "@type": "Service",
      "@id": `${siteUrl}/#brand-identity`,
      name: "Brand Identity Design",
      serviceType: "Brand identity and visual direction",
      description:
        "Distinctive visual identity systems and consistent brand communication.",
      provider: { "@id": personUrl },
      brand: { "@id": `${siteUrl}/#brand` },
      areaServed: ["India", "Worldwide"],
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${dmSans.variable} ${playfair.variable}`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
