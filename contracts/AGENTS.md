# Contract artifacts

## Published inputs

The private core package is pinned by `contracts/core/lock.json`. Its `ref` names the approved registry repository and `digest` is the complete sha256 manifest digest. Preserve the raw OCI manifest as `oci-manifest.json` and the five unmodified layers in a separate, explicitly supplied directory. Keep all private payloads outside version control. Only the contract job may read packages. It authenticates to GHCR, pulls by digest and separately verifies the raw manifest's build attestation against the publisher, workflow and branch. Review the published commit and package grants independently.

Verify the raw digest first. Then check the v1 descriptors and ordered titles, sizes and digests of `manifest.json`, `openapi.yaml`, `permissions.json`, `events.json` and `diff.json`. The inner manifest authenticates the other four files. Its source, timestamp and commit must match the OCI annotations. Check canonical JSON, ordered permission IDs and events, integer event version, event data schemas and the publisher's diff. A local digest check cannot establish who signed a release.

CI compares pull requests to the base commit and existing pushes to the previous tip. A branch push with an all-zero before value fails. Introduce the first lock through an ordinary pull request. A tag or a scheduled or manual recheck must select a commit on the protected master first-parent history. Compare against the parent of the latest pin transition on that history. Reject missing history, a self-comparison or a deleted pin. Only a baseline with no prior lock history qualifies as an initial lock. Same-pin acknowledgement checks preserve prior records and the publisher prefix. Verify protection and approval separately.

## Updating the pin

1. Resolve the target release and obtain the verified directory. Use `CONTRACT_BASE_SHA` for the full comparison commit in CI. Local checks use HEAD unless an explicit commit is supplied. When the two pins differ, also supply the previous artifact directory as the second argument. Every real command requires the target directory.
2. Run `pnpm run test:contract-fixtures` and `pnpm run check:contract-real <target> [<previous>]`. Report rejected contract data at its pointer. Keep test inputs in `tests/contracts`. Never edit the published bytes or substitute test data.
3. Review every publisher breaking entry and every frontend difference against the previous consumer pin, including skipped releases. The validator reports the ordered records required in `contracts/core/acknowledgements.json`. Each publisher record binds its entry and position to the target digest. Consumer records bind each changed location and value hashes to both digests. Missing, stale or reordered records fail. Keep acknowledgements unchanged until the next pin change. Confirm compatibility, permission changes and independent approval separately.
4. Run `pnpm run generate:sdk <target> [<previous>]`, `pnpm run check:sdk-drift <target> [<previous>]` and `pnpm run typecheck`. Submit the lock, acknowledgements, registry, generated changes and affected consumers together. The drift check compares file names and exact bytes.

## Browser and server boundaries

In `contracts/core/operations.json`, register each unique operation ID under `operations` and list only browser-consumed event names under `events`. Each event must exist in the verified catalog. Sort the list by UTF-8 bytes without duplicates. Both fields participate in the same pin comparison, acknowledgement and SDK drift checks.

The server-only record `{"browser": false}` grants no capabilities. A browser record requires explicit availability, timeout, CSRF, idempotency, preconditions, conflict routing and response format. The transport decodes errors against the public `Error` schema. For each browser operation, `CONTRACT-ERROR-RESPONSES` requires at least one 4xx response. Every declared 4xx and 5xx response, including `4XX` and `5XX` ranges, must use only `application/json` with a schema resolving to `#/components/schemas/Error`.

Redocly runs recommended-strict with eight explicit correctness rules. The publisher owns licensing, tag descriptions, operation summaries and unused components. The browser rule replaces the global 4xx requirement. All remaining enabled rules run at error. Schema siblings of references go through the same visitors. For each discriminator target, check the field against that target and the positive declarations of the enclosing object at the use site. Sibling alternatives cannot supply it. Use bundled pointers. Swagger Parser independently validates the envelope.

Links must name one operation by ID or local pointer. Each supplied target parameter must resolve uniquely by name or location and name after path and operation parameters are combined. Source expressions are limited to declared request query, path and header parameters. Other expressions, Link request bodies and server overrides are unsupported. Review type compatibility and service behavior independently.

Keep Ajv 2020-12 strict keyword, number, format and tuple checks. Each required name and both sides of dependentRequired must be declared at that instance position. Group references, allOf, conditional and dependent schemas. Check each alternative against its own and outer declarations. A `contains` predicate can name fields declared by any `items` variant. Each item variant remains independently checked. Negation contributes no outer declarations. For each prefix index and named property, merge the items and additionalProperties constraints that apply there in other conjuncts. Generation rejects legacy dependencies, prefixItems with contains, schema-valued unevaluatedProperties or unevaluatedItems, and incompatible alternatives in authorized operations, authorized events and Error. Event references must stay inside the event schema. Boolean schemas are referenceable leaves.

Compare each oneOf or anyOf branch with the outer conjunction at every instance position. Pair if with then, include the empty alternative for a missing branch and consider each dependent schema with and without its trigger. At item positions consider items alone and items together with each contains predicate. Only matching elements gain the predicate's declarations. Ignore alternatives whose type, const or enum excludes objects. Other alternatives must agree on named properties or closure, schema-valued dictionary coverage and free objects. Compare dictionary values recursively. Named alternatives may declare different keys.

Use literal boolean additionalProperties: false for closed objects; referencing a false boolean schema via $ref under additionalProperties is classified as a violation rather than drift.

Generate standalone ESM only for listed events and authorized operations. Emit the public Error validator, operation entry and type declarations only when at least one operation is authorized. With both grants empty, as they are today, generation writes nothing and drift requires the `generated/` directory to be absent.

For event-only generation, review same-schema event substitutions in the registry because numbered validators may be byte-identical.

The first PR authorizing a browser operation must create the `@aster/api-core` workspace package and decide how generated code is linted. Keep lint and Knip coverage unchanged until then.

Fixtures exercise parameterless GETs and required JSON POSTs with CSRF and an idempotency key, HTTP 200 JSON success and declared public errors under the root server. No live write or event subscription is wired. Recursive projection is unsupported.

Validate serialized requests against the original schema before dispatch. At each declared object position, reject any key absent from the shared read and write declaration table. A key declared only in another branch is allowed if the original schema accepts the request. Free objects and dictionary keys remain open to their schema constraints.

Pattern-matched values are validated against their schemas. Review nested request closure when a value is reached only through patternProperties.

Validate reads against the original schema and project the union of declared keys and matching patterns at each instance position. Validate the projection again. Only an invalid original whose projection passes signals drift. Other failures are violations at the first failing instance pointer. Transport retains only status, code, optional request ID and registered recovery from a validated HTTP error.
