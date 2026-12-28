import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Só o Dockerfile pede "standalone": a publicação de hoje não muda.
  output: process.env.NEXT_OUTPUT as NextConfig["output"],
  // O next dev criaria um AGENTS.md na pasta a cada execução.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // O endereço da senha é o segredo dela: não vai para outro site nem para buscador.
  headers: async () => [
    {
      source: "/s/:token",
      headers: [
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
      ],
    },
  ],
};

export default nextConfig;
