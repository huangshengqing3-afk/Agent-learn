import { fileURLToPath } from "node:url";

const workspace = fileURLToPath(new URL("../../..", import.meta.url));

/** @type {import('next').NextConfig} */
const config = {
  devIndicators: false,
  poweredByHeader: false,
  agentRules: false,
  outputFileTracingRoot: workspace,
  images: { disableStaticImages: true },
  transpilePackages: ["a13n-ui"],
  webpack(config) {
    // The shared Service client uses ESM extensions in its TypeScript imports.
    config.resolve.extensionAlias = {
      ...config.resolve.extensionAlias,
      ".js": [".js", ".ts", ".tsx"],
    };
    // Console's image imports are URLs shared by Vite and the Next.js preview.
    config.module.rules.push({
      test: /\.(?:avif|gif|ico|jpe?g|png|svg|webp)$/i,
      issuer: /\.[cm]?[jt]sx?$/,
      type: "asset/resource",
      generator: { filename: "static/media/[name].[contenthash][ext]" },
    });
    return config;
  },
};

export default config;
