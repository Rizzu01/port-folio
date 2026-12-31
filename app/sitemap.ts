import type { MetadataRoute } from "next";

const siteUrl = "https://www.creativerizz.in";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = [
    { path: "", priority: 1, changeFrequency: "weekly" as const },
    { path: "/tools", priority: 0.8, changeFrequency: "monthly" as const },
    { path: "/tools/image-to-vector", priority: 0.8, changeFrequency: "monthly" as const },
    { path: "/tools/invoice-generator", priority: 0.8, changeFrequency: "monthly" as const },
    { path: "/tools/pdf-editor", priority: 0.8, changeFrequency: "monthly" as const },
    { path: "/tools/image-editor", priority: 0.8, changeFrequency: "monthly" as const },
    { path: "/tools/file-converter", priority: 0.8, changeFrequency: "monthly" as const },
    { path: "/work", priority: 0.9, changeFrequency: "weekly" as const },
    { path: "/ui-ux-design", priority: 0.8, changeFrequency: "monthly" as const },
    { path: "/graphic-design", priority: 0.8, changeFrequency: "monthly" as const },
    { path: "/web-design", priority: 0.8, changeFrequency: "monthly" as const },
    { path: "/branding", priority: 0.7, changeFrequency: "monthly" as const },
    { path: "/fintech-crypto-design", priority: 0.7, changeFrequency: "monthly" as const },
    { path: "/privacy-policy", priority: 0.2, changeFrequency: "yearly" as const },
  ];

  return pages.map(({ path, priority, changeFrequency }) => ({
    url: path ? `${siteUrl}${path}` : siteUrl,
    changeFrequency,
    priority,
  }));
}

