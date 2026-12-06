import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  preview: {
    realtime: true,
  },
  auth: false,
  aiGateway: true,
  functions: {
    suggestnote: {
      name: "Other Half note ideas",
      source: "./functions/suggest-note.ts",
      env: {
        OTHER_HALF_FUNCTION_SECRET: {
          value: process.env.OTHER_HALF_FUNCTION_SECRET,
          required: true,
        },
      },
    },
  },
  buckets: {
    uploads: { access: "private" },
  },
  branch: (branch) => {
    if (branch.isDefault) {
      return {};
    }
    if (!branch.exists) {
      return { ttl: "7d" };
    }
    return {};
  },
});
