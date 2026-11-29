import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@macalegge/shared"],
  serverExternalPackages: ["unpdf"],
  poweredByHeader: false,
};

export default config;
