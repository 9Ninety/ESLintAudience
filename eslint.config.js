import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/", "tests/fixtures/"] },
  ...tseslint.configs.recommended,
);
