import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    screens: {
      sm: "600px",
      md: "900px",
      xl: "1280px",
    },
    extend: {},
  },
  plugins: [],
};

export default config;
