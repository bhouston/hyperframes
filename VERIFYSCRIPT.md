# VerifyScript contracts

This branch adds VerifyScript contracts to HyperFrames. Run the check from the repository root.

```sh
bun install --frozen-lockfile --ignore-scripts
bun run verify
```

The study tracks 480 contract proofs. The check with a 4 GiB heap reached the five-hour time limit before completing.

The contracts cover two folders: `packages/parsers/src` and `packages/core/src`. They describe times and lengths of clips, the scanners for HTML, CSS and scripts, settings of audio and colors, and the checks of messages between the studio and the preview. The other folders of the project have no contracts.

`verifyscript.tsconfig.json` lists the files with contracts. It sets `preserveSymlinks`, because VerifyScript otherwise stops at an import from one package of the workspace into the other. A `@requires` clause names the inputs that a proof covers. Nothing checks the callers that have no contract.

The type `int` comes from `@verifyscript/core`, is only a type and leaves no trace at run time.

`bun run verifyscript.test.mjs` calls more functions of the same folders with generated inputs. These tests prove nothing.
