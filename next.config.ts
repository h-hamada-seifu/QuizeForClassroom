import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // pdf-parseがNode.jsのfsモジュールを使用するため
  serverExternalPackages: ['pdf-parse'],
};

export default nextConfig;
