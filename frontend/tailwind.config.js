/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx}", "./components/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        fog: "#f3f6f7",
        mist: "#e1e8eb",
        ink: { DEFAULT: "#0b1f30", soft: "#13304a" },
        slate2: "#566a7a",
        // primary brand colour (emerald), matched to the landing page
        tide: {
          DEFAULT: "#0c8a5f",
          dark: "#09704d",
          deep: "#063d2b",
          light: "#e3f8ef",
          bright: "#3fe3a4",
        },
        signal: "#e8a33d",
        brick: "#b4432f",
        pine: "#0f8a5c",
        mint: { DEFAULT: "#22c98b", bright: "#3fe3a4", dark: "#0f9466", light: "#e3f8ef" },
        navy: { DEFAULT: "#071c2c", soft: "#0b2a3d", deep: "#04121d" },
      },
      fontFamily: {
        display: ["Calibri", "Carlito", "system-ui", "sans-serif"],
        sans: ["Calibri", "Carlito", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(15,27,42,0.04), 0 4px 16px -4px rgba(15,27,42,0.06)",
        lift: "0 2px 4px rgba(15,27,42,0.04), 0 16px 40px -12px rgba(15,27,42,0.16)",
        glow: "0 8px 24px -8px rgba(34,201,139,0.6)",
        mint: "0 10px 30px -10px rgba(34,201,139,0.7)",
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
