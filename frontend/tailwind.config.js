/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
      colors: {
        navy: {
          950: "#060913",
          900: "#0B1120",
          850: "#101729",
          800: "#161F35",
          700: "#1F2A44",
        },
        accent: {
          blue: "#3B82F6",
          violet: "#8B5CF6",
        },
      },
    },
  },
  plugins: [],
};
