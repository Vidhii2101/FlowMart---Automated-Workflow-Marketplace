/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],

  theme: {
    extend: {
      colors: {
        flowlime: {
          DEFAULT: "#2563EB",
          hover: "#1D4ED8",
          light: "#60A5FA",
          muted: "#64748B",
          dim: "rgba(37, 99, 235, 0.12)",
        },

        flowdark: {
          DEFAULT: "#FFFFFF",
          surface: "#F8FAFC",
          card: "#FFFFFF",
          cardHover: "#EFF6FF",
          border: "#DBEAFE",
          borderLight: "#93C5FD",
          muted: "#64748B",
          text: "#0F172A",
          textSecondary: "#475569",
        },
      },

      boxShadow: {
        "glow-lime":
          "0 0 25px -5px rgba(37, 99, 235, 0.25)",

        "glow-sm":
          "0 0 15px -3px rgba(37, 99, 235, 0.2)",
      },

      fontFamily: {
        sans: [
          "Inter",
          "system-ui",
          "-apple-system",
          "sans-serif",
        ],
      },
    },
  },

  plugins: [],
};
