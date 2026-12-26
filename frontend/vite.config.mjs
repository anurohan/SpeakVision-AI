import tailwind from "@tailwindcss/vite";
export default {
  plugins: [tailwind()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": {
        target: process.env.SPEAKVISION_API || "http://127.0.0.1:8000",
        ws: true,
      },
    },
  },
};
