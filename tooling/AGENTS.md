# tooling/ — gates, generators, budgets

## Current coverage

See the root command table for tested examples. Application source checks combine workspace entries, source enumeration and the resolved dependency graph. Tool scripts receive separate syntax and import checks. The suppression scan recognizes specified lint, TypeScript and Vite comments. Review all other bypasses manually. Browser and image results require their respective environments.

Use the shared scope, property key and TypeScript expression helpers in `conflicts/scope.mjs`. Source fixture tables under `tooling/fixtures` pair legal and illegal snippets with expected diagnostics. Each source case key combines a rule ID, a space and a valid snippet. Its value supplies one or more mutations. A caret marks each expected start column. Structural tables use a valid control in their harness. Unbound values, native JSX attributes and bulk write targets require explicit authorization. TypeScript resolves DOM members by their declarations, including mapped properties and direct or spread JSX attributes on viable branches of the contextual union. UI may hold refs and call registered members. Registered host adapters have file-specific permissions. Geometry checks admit the registered direct numeric setter form. Review new host adapters, erased types and indirect capability flow manually. Review every change to the workflow command inventory, script implementations, package grants and provenance step independently. Static checks cannot establish remote job results, third-party behavior or service worker activity.

Review assignment destructuring of DOM values separately from declarations and direct member accesses.

JSX union branch pruning matches literal discriminant values rather than excess-property absence; use an explicit literal discriminant when mixing custom and DOM-typed union branches.

Check the union of source-required utilities and recognized linked CSS utilities against computed style references. Exclude the approved inline preview templates and Storybook's own `sb-*` classes in the preview.

Linked CSS discovery covers top-level and @layer single-class, unquoted [aria-invalid=true] and [data-disabled] rules; review @media-wrapped or pseudo-class utilities not referenced in source separately.

Oxlint compares the applied configuration with `tests/lint/effective.json`. The paired inputs live in `tests/lint/pairs.json`. Type-dependent additions target TypeScript projects. The pseudo-locale check in `tests/i18n/pseudo.mjs` uses the built story index and the route inventory. It checks rendered DOM and accessible text at sampled Chromium states, including the anonymous protected page and dialog. Canvas pixels and untriggered interactions need separate tests. Review additional states, interaction paths and assistive technology behavior independently.

ID references are checked through text content, text attributes and exposed AX text. Review hidden form values separately.

Check each workspace script table. The gate checks the root turbo.json and dry-run task IDs, commands and dependencies. Review package-level cache overrides separately. The policy does not prove what a command does internally. Verify dependencies and source changes separately.

The catalog pins reviewed Redocly and Ajv tooling. The source check restricts their compiler imports to the OpenAPI tools. Only transport's runtime entry exposes the reviewed Ajv helpers and standalone format definitions. The chunk check resolves those entries using production conditions. Catalog membership and license inventory alone do not grant import approval.

## Requirements when writing a gate

These are authoring requirements. The command table lists the cases currently tested.

Provide all of the following for each rule.

- a stable id (e.g. `UI-POLICY-003`);
- a message that says how to fix the violation;
- at least one passing fixture and one failing fixture in the owning suite, either inline or under its fixture directory.

Run fixtures alongside real scans. Assert the rule ID and source location for each invalid source example.

Design gates to fail closed. Treat each of the following as a failure.

- zero files scanned;
- a missing or unparsable config;
- a plugin that does not load;
- an unresolved entry point;
- a failing fixture that is not rejected.

## Exceptions

Suppression comments are forbidden. A future exception mechanism requires human review, ownership, reasons, stable identifiers and detection of stale exceptions.

## Changing the dependency matrix or allowlists

- Edit `tooling/deps/`.
- Add a passing fixture for each newly allowed edge and keep the existing failing fixtures.
- Explain the edge in the PR. These changes always require human approval.
