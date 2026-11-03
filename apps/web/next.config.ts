import path from "node:path";
import createMDX from "@next/mdx";
import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

const config: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: path.resolve(process.cwd(), "../.."),
  poweredByHeader: false,
  // Workspace packages ship TypeScript sources.
  transpilePackages: ["@faultline/core", "@faultline/db", "@vantedev/faultline-sdk"],
  reactStrictMode: true,
  // Docs are MDX files under app/docs.
  pageExtensions: ["ts", "tsx", "mdx"],
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The dashboard must not be framed; public status pages may be embedded.
      { source: "/((?!status/).*)", headers: [{ key: "X-Frame-Options", value: "DENY" }] },
    ];
  },
};

const withMDX = createMDX({
  options: { remarkPlugins: ["remark-gfm"], rehypePlugins: ["rehype-slug"] },
});

export default withMDX(config);
