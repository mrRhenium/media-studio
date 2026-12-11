import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  // TYPOGRAPHY GUARD: font sizes come from the tokens in src/app/globals.css (text-card-title, text-hint, ...).
  // A raw pixel size or a Tailwind default size would drift away from the rest of the app, so it fails lint.
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "Literal[value=/(^|[\\s:!])text-(\\[[0-9.]+(px|rem|em)\\]|xs|sm|base|lg|xl|[2-9]xl)([\\s\"'`]|$)/]",
          message:
            "Don't set a font size by hand. Use a role from the typography tokens in src/app/globals.css, e.g. text-card-title, text-hint, text-button.",
        },
        {
          selector:
            "TemplateElement[value.raw=/(^|[\\s:!])text-(\\[[0-9.]+(px|rem|em)\\]|xs|sm|base|lg|xl|[2-9]xl)([\\s\"'`]|$)/]",
          message:
            "Don't set a font size by hand. Use a role from the typography tokens in src/app/globals.css, e.g. text-card-title, text-hint, text-button.",
        },
        {
          selector: "Property[key.name=/^(fontSize|contentFontSize|contentFontSizeLG)$/][value.type='Literal']",
          message:
            "Don't hard-code a font size. Use a text-* token class, or read it from the --fs-* tokens (see getFontSizes in src/lib/brand.ts).",
        },
      ],
    },
  },
]);

export default eslintConfig;
