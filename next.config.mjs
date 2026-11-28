/** @type {import('next').NextConfig} */
const nextConfig = {
  // the simulation controllers own their canvases and audio; one mount per page view
  reactStrictMode: false,
  eslint: { ignoreDuringBuilds: true },
  transpilePackages: ['three'],
};
export default nextConfig;
