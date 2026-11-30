import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Local `next dev` only: forward /api to the FastAPI server (uv run uvicorn target_tribunal.server:app).
  // On Vercel, Services routing in ../vercel.json sends /api to the Python backend instead.
  // Set TRIBUNAL_API_PROXY to forward /api from a local production server too
  // (`next build && next start`), which is how the app is checked in a browser
  // without the dev server's HMR socket.
  async rewrites() {
    const local = process.env.NODE_ENV === "development" || process.env.TRIBUNAL_API_PROXY;
    if (!local || process.env.VERCEL) return [];
    return [{ source: "/api/:path*", destination: "http://127.0.0.1:8000/api/:path*" }];
  },
};

export default nextConfig;
