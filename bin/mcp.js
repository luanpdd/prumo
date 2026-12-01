#!/usr/bin/env node
// Dual-mode entrypoint for `prumo-mcp` and backwards-compatible `kit-mcp`.
//
// MCP clients launch with NO extra args and speak JSON-RPC over stdio — bare
// invocation starts the stdio server (emitting nothing on stdout, per MCP spec).
// When invoked WITH arguments (`prumo-mcp doctor`, `kit-mcp install claude-code`,
// `... pack list`), dispatch to the CLI so terminal commands never hang on stdio.
if (process.argv.length > 2) {
  await import('../src/cli/index.js');
} else {
  const { startStdio } = await import('../src/mcp-server/index.js');
  startStdio().catch((e) => {
    process.stderr.write(`prumo-mcp (kit-mcp) failed to start: ${e.stack ?? e.message}\n`);
    process.exit(1);
  });
}
