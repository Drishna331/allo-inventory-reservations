import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#171717",
        paper: "#f8faf7",
        line: "#d8dfd2",
        moss: "#46624a",
        clay: "#a24f36",
        sky: "#d9ebf2"
      }
    }
  },
  plugins: []
};

export default config;
