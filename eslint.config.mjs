import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // The service-role client bypasses RLS: only admin server actions may import it.
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@/lib/supabase/admin",
              message: "Service-role client bypasses RLS. Only src/features/admin/server/actions.ts may import it.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/features/admin/server/actions.ts"],
    rules: { "no-restricted-imports": "off" },
  },
  {
    // Shared building blocks must not depend on features.
    files: ["src/components/**", "src/lib/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [{ name: "@/lib/supabase/admin", message: "Service-role client bypasses RLS." }],
          patterns: [{ group: ["@/features/*"], message: "components/ and lib/ must not import from features/." }],
        },
      ],
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "src/types/database.types.ts", "supabase/**"]),
]);

export default eslintConfig;
