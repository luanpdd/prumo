#!/usr/bin/env node
// Dual-mode entrypoint for `prumo` (and backwards-compatible `kit` alias).
//
// `npx -y @luanpdd/prumo <subcommand>` or interactive TTY runs the CLI.
// Bare non-TTY invocation (`npx -y @luanpdd/prumo` inside `.mcp.json` stdio)
// starts the MCP server so zero-arg npx works in MCP hosts without hanging CLI.
if (process.argv.length > 2 || process.stdin.isTTY) {
  await import('../src/cli/index.js');
} else {
  const { startStdio } = await import('../src/mcp-server/index.js');
  startStdio().catch((e) => {
    process.stderr.write(`prumo-mcp failed to start: ${e.stack ?? e.message}\n`);
    process.exit(1);
  });
}
