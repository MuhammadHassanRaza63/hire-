/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx}", "./components/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        fog: "#f4f6f8",
        mist: "#e3e8ee",
        ink: { DEFAULT: "#0f1b2a", soft: "#1b2a3c" },
        slate2: "#5b6b7c",
        tide: {
          DEFAULT: "#1f6f78",
          dark: "#175760",
          deep: "#0e3f46",
          light: "#e3f1f2",
          bright: "#5fbfc9",
        },
        signal: "#e8a33d",
        brick: "#b4432f",
        pine: "#2f7a4f",
      },
      fontFamily: {
        display: ["Calibri", "Carlito", "system-ui", "sans-serif"],
        sans: ["Calibri", "Carlito", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(15,27,42,0.04), 0 4px 16px -4px rgba(15,27,42,0.06)",
        lift: "0 2px 4px rgba(15,27,42,0.04), 0 16px 40px -12px rgba(15,27,42,0.16)",
        glow: "0 8px 24px -8px rgba(31,111,120,0.55)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: 0, transform: "translateY(6px)" },
          "100%": { opacity: 1, transform: "translateY(0)" },
        },
      },
      animation: { "fade-up": "fade-up 0.35s ease-out both" },
    },
  },
  plugins: [],
};
