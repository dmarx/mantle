// src/mcp/protocol.js
// The Model Context Protocol's stdio transport, server side, for tools only:
// JSON-RPC 2.0 messages, one per line, on stdin and stdout (stderr is for
// logs). It answers initialize, ping, tools/list and tools/call, and refuses
// any other request by name. A tool's arguments are checked against its
// inputSchema (the subset this server's tools use) before it runs: an
// argument the tool doesn't take is refused, not ignored (DP-007). A tool
// that throws answers with isError and its message, which is how MCP tells
// the model a call failed, rather than as a protocol error.
//
// Written here rather than taken from the SDK, whose server brings an HTTP
// stack (express, hono, cors) that a stdio server never runs.
import { createInterface } from "node:readline";

export const PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

const TYPES = {
  string: (v) => typeof v === "string",
  integer: (v) => Number.isInteger(v),
  number: (v) => typeof v === "number" && Number.isFinite(v),
  boolean: (v) => typeof v === "boolean",
  object: (v) => typeof v === "object" && !Array.isArray(v),
};

/** The problems with `args` against a tool's inputSchema, as sentences; [] when there are none. */
export function check(schema, args) {
  if (args === null || typeof args !== "object" || Array.isArray(args)) return ["arguments must be an object"];
  const props = schema.properties ?? {};
  const problems = [];
  for (const k of schema.required ?? []) if (args[k] === undefined || args[k] === null) problems.push(`\`${k}\` is required`);
  for (const [k, v] of Object.entries(args)) {
    const p = props[k];
    if (!p) {
      problems.push(`\`${k}\` is not an argument of this tool; it takes ${Object.keys(props).join(", ")}`);
      continue;
    }
    if (v === null || v === undefined) continue;
    if (p.type && !TYPES[p.type](v)) problems.push(`\`${k}\` must be ${/^[aeiou]/.test(p.type) ? "an" : "a"} ${p.type}, not ${JSON.stringify(v)}`);
    else if (p.enum && !p.enum.includes(v)) problems.push(`\`${k}\` must be one of ${p.enum.join(", ")}, not ${JSON.stringify(v)}`);
    else if (p.minimum !== undefined && v < p.minimum) problems.push(`\`${k}\` must be at least ${p.minimum}`);
    else if (p.maximum !== undefined && v > p.maximum) problems.push(`\`${k}\` must be at most ${p.maximum}`);
  }
  return problems;
}

/**
 * Serve `tools` ([{name, description, inputSchema, run(args) -> object}]) over a line stream.
 * Each answer is the object as JSON text, and as structuredContent where the protocol version has it.
 */
export function serve({ tools, info, instructions, input = process.stdin, output = process.stdout, log = (m) => process.stderr.write(`${m}\n`) }) {
  const byName = new Map(tools.map((t) => [t.name, t]));
  let version = PROTOCOL_VERSIONS[0];
  const send = (msg) => output.write(`${JSON.stringify({ jsonrpc: "2.0", ...msg })}\n`);
  const methods = {
    initialize(params) {
      const asked = params?.protocolVersion;
      version = PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0];
      return { protocolVersion: version, capabilities: { tools: { listChanged: false } }, serverInfo: info, ...(instructions ? { instructions } : {}) };
    },
    ping: () => ({}),
    "tools/list": () => ({ tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) }),
    async "tools/call"(params) {
      const tool = byName.get(params?.name);
      if (!tool) throw Object.assign(new Error(`no tool \`${params?.name}\`; there are ${[...byName.keys()].join(", ")}`), { code: -32602 });
      const args = params.arguments ?? {};
      const problems = check(tool.inputSchema, args);
      if (problems.length) return { content: [{ type: "text", text: `${tool.name}: ${problems.join("; ")}` }], isError: true };
      try {
        const result = await tool.run(args);
        return { content: [{ type: "text", text: JSON.stringify(result, null, 1) }],
          ...(version >= "2025-06-18" ? { structuredContent: result } : {}) };
      } catch (error) {
        return { content: [{ type: "text", text: `${tool.name}: ${error?.message ?? error}` }], isError: true };
      }
    },
  };
  async function handle(line) {
    if (!line.trim()) return;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      send({ id: null, error: { code: -32700, message: "not JSON" } });
      return;
    }
    const isRequest = msg.id !== undefined && msg.id !== null;
    if (!msg.method) return; // a response to nothing this server asked
    const method = methods[msg.method];
    if (!method) {
      if (isRequest) send({ id: msg.id, error: { code: -32601, message: `no method \`${msg.method}\`; this server answers ${Object.keys(methods).join(", ")}` } });
      return; // a notification (notifications/initialized, cancelled) needs no answer
    }
    try {
      const result = await method(msg.params);
      if (isRequest) send({ id: msg.id, result });
    } catch (error) {
      log(`${msg.method}: ${error?.stack ?? error}`);
      if (isRequest) send({ id: msg.id, error: { code: error.code ?? -32603, message: String(error?.message ?? error) } });
    }
  }
  const lines = createInterface({ input, crlfDelay: Infinity });
  const pending = new Set();
  lines.on("line", (line) => {
    const p = handle(line).finally(() => pending.delete(p));
    pending.add(p);
  });
  return new Promise((done) => lines.on("close", () => Promise.all(pending).then(done)));
}
