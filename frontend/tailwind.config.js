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
          DEFAULT: "#B7FF3C",
          hover: "#a3ea2c",
          light: "#c8ff66",
          muted: "#8dbd28",
          dim: "rgba(183, 255, 60, 0.12)",
        },

        flowdark: {
          DEFAULT: "#0B0B0B",
          surface: "#121212",
          card: "#181818",
          cardHover: "#1f1f1f",
          border: "#27272a",
          borderLight: "#3f3f46",
          muted: "#71717a",
          text: "#f4f4f5",
          textSecondary: "#a1a1aa",
        },
      },

      boxShadow: {
        "glow-lime":
          "0 0 25px -5px rgba(183, 255, 60, 0.25)",

        "glow-sm":
          "0 0 15px -3px rgba(183, 255, 60, 0.2)",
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