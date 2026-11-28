import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Local `next dev` only: forward /api to the FastAPI server (uv run uvicorn target_tribunal.server:app).
  // On Vercel, Services routing in ../vercel.json sends /api to the Python backend instead.
  async rewrites() {
    if (process.env.NODE_ENV !== "development" || process.env.VERCEL) return [];
    return [{ source: "/api/:path*", destination: "http://127.0.0.1:8000/api/:path*" }];
  },
};

export default nextConfig;
