import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [],
      fallback: [{
        source: "/vector-runtime/inkvec/inkvec_studio_wasm_bg.wasm",
        destination: "https://contour-studio-gold.vercel.app/inkvec/inkvec_studio_wasm_bg.wasm",
      }],
    };
  },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "i.pinimg.com",
        pathname: "/**",
      },
    ],
  },
};

export default nextConfig;
