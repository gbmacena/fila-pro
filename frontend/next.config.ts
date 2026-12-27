import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // O next dev criaria um AGENTS.md na pasta a cada execução.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
