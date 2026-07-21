# eslint-plugin-audience

ESLint rules that make a declaration's intended audience machine-readable and enforceable.

A JSDoc tag on the declaration says who may use it. Importing it into a file whose allowed audiences do not intersect the declared ones is a lint error.

## Setup

```bash
pnpm add -D eslint-plugin-audience
```

## Requirements

- ESLint 10+ with flat config
- `@typescript-eslint/parser` 8+ with type information (`projectService: true` or `project`) for `enforce-audience` and `enforce-audience-align`

The plugin has no glob logic or fixed vocabulary. Which files each rule applies to and the audience values all come from your flat config. Tag names are fixed: `@audience`, `@audience-align`.

## Rules

### `audience/declare-audience`

#### Example

```json
{
  "audience/declare-audience": [
    "error",
    {
      "values": ["corporate", "self-service", "public", "batch"],
      "targets": ["class", "enum-member"],
      "namePattern": "UseCase$"
    }
  ]
}
```

#### Options

**values**: allowed audience vocabulary.

**targets**: declaration kinds that must carry the tag. Values: `class`, `function`, `variable`, `interface`, `type`, `enum`, `enum-member`.

**namePattern**: regex filtering which declarations must carry the tag.

#### Multiple audiences

```typescript
/** @audience corporate, self-service */
export class SharedUseCase {}
```

### `audience/enforce-audience`

Checks imports and enum-member accesses against the file's `allow` list. An imported symbol resolves through TypeScript to its declaration. Enum-member access like `SomeEnum.Member` is checked when the enum is imported under its exported name and matches `namePattern`.

```json
{
  "audience/enforce-audience": [
    "error",
    {
      "allow": ["self-service", "public"],
      "namePattern": "Topic$",
      "checkTypeImports": true
    }
  ]
}
```

#### Options

**allow**: audiences this file may use.

**namePattern**: regex matching the enum name at a member-access site like `SomeEnum.Member`. Members of a matching enum are checked.

**checkTypeImports**: include `import type` and inline `type` specifiers.

### `audience/enforce-audience-align`

Verifies linked declarations have compatible audiences. The first link's audiences must be a subset of the following links'.

```typescript
/** @audience-align {@link ListReports}, {@link ListReportsUseCase} */
async listReports(...) { ... }
```

```json
{
  "audience/enforce-audience-align": [
    "error",
    {
      "require": {
        "decorators": ["Get", "Post", "Put", "Delete"],
        "methodNamePattern": "^(get|list|create|update|delete)"
      }
    }
  ]
}
```

#### Options

**require.decorators**: decorator names that require the tag.

**require.methodNamePattern**: regex for method names that require the tag.

## Configuration

Scoping is done with flat-config `files` blocks: one block per app expresses that app's allowlist. Spread `audience.configs.recommended` into each block that needs a rule. The block's own `rules` key replaces the preset's entries.

The preset turns all rules on but supplies no options, and every rule requires options. So a block that spreads the preset without configuring the rules it enables fails at config load instead of silently checking nothing:

```
Error: Key "rules": Key "audience/declare-audience": Value [] should NOT have fewer than 1 items.
```

That is also why the preset is spread per scoped block rather than once globally: an unscoped spread arms `declare-audience` on every file, including ones only the `enforce-audience` blocks configure, and the config fails to load.

```js
// eslint.config.mjs
import { defineConfig } from "eslint/config";
import audience from "eslint-plugin-audience";

export default defineConfig([
  // ...your parser setup with projectService enabled...
  {
    ...audience.configs.recommended,
    files: ["libs/**/use-cases/**/*.ts"],
    rules: {
      "audience/declare-audience": [
        "error",
        {
          values: ["corporate", "self-service", "public", "batch"],
          targets: ["class"],
          namePattern: "UseCase$",
        },
      ],
    },
  },
  {
    ...audience.configs.recommended,
    files: ["apps/self-service-app/**"],
    rules: {
      "audience/enforce-audience": [
        "error",
        {
          allow: ["self-service", "public"],
          namePattern: "Topic$",
        },
      ],
    },
  },
  {
    ...audience.configs.recommended,
    files: ["apps/corporate-app/**"],
    rules: {
      "audience/enforce-audience": [
        "error",
        { allow: ["corporate"], namePattern: "Topic$" },
      ],
    },
  },
  {
    ...audience.configs.recommended,
    files: ["apps/*-worker/**"],
    rules: {
      "audience/enforce-audience": [
        "error",
        { allow: ["batch"], namePattern: "Topic$" },
      ],
    },
  },
]);
```

## License

GPL-2.0-only
