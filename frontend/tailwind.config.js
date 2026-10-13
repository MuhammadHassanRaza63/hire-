/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx}", "./components/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        fog: "#eef1f4",
        mist: "#dde3e9",
        ink: "#13202e",
        slate2: "#5a6b7b",
        tide: { DEFAULT: "#1f6f78", dark: "#175760", light: "#d5e8ea", bright: "#5fbfc9" },
        signal: "#e8a33d",
        brick: "#b4432f",
        pine: "#2f7a4f",
      },
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
