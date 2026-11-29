import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@lex/shared"],
  serverExternalPackages: ["unpdf"],
  poweredByHeader: false,
};

export default config;
