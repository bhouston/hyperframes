# VerifyScript contracts

This branch adds VerifyScript contracts to HyperFrames. Check them with VerifyScript 0.0.24:

```sh
bun install --frozen-lockfile
bun run verify
```

The check verifies 429 functions and ends with no diagnostics. It takes about six minutes and 2 GB of memory.

The contracts cover two folders: `packages/parsers/src` and `packages/core/src`. They describe times and lengths of clips, the scanners for HTML, CSS and scripts, settings of audio and colors, and the checks of messages between the studio and the preview. The other folders of the project have no contracts.

`verifyscript.tsconfig.json` lists the files with contracts. It sets `preserveSymlinks`, because VerifyScript otherwise stops at an import from one package of the workspace into the other. A `@requires` clause names the inputs that a proof covers. Nothing checks the callers that have no contract.

The type `int` comes from `@verifyscript/core`, is only a type and leaves no trace at run time.

`bun run verifyscript.test.mjs` calls more functions of the same folders with generated inputs. These tests prove nothing.
