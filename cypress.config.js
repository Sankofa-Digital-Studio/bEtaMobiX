import { defineConfig } from "cypress";
import react from "@vitejs/plugin-react";

export default defineConfig({
  projectId: "r8cr2x",
  e2e: {
    baseUrl: "http://127.0.0.1:4170",
    supportFile: false,
  },
  component: {
    devServer: {
      framework: "react",
      bundler: "vite",
      viteConfig: { plugins: [react()] },
    },
    specPattern: "cypress/component/**/*.cy.{js,jsx}",
    supportFile: false,
  },
});
