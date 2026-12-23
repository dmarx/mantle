// tests/mcp-protocol.test.js
// The record server's MCP transport (src/mcp/protocol.js): what a client sends, what it gets back.
import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import { check, serve } from "../src/mcp/protocol.js";

const SCHEMA = { type: "object", required: ["code"], properties: {
  code: { type: "string" }, hops: { type: "integer", enum: [1, 2] }, page: { type: "integer", minimum: 1 }, boost: { type: "boolean" } } };

const TOOLS = [
  { name: "echo", description: "echoes", inputSchema: SCHEMA, run: async (a) => ({ got: a }) },
  { name: "fail", description: "throws", inputSchema: { type: "object", properties: {} }, run: async () => { throw new Error("no document has code `X-1`"); } },
];

// Send lines, collect every answer the server writes until the input closes.
async function session(messages) {
  const input = new PassThrough();
  const output = new PassThrough();
  const lines = [];
  output.on("data", (chunk) => lines.push(...String(chunk).split("\n").filter(Boolean)));
  const done = serve({ tools: TOOLS, info: { name: "t", version: "0" }, instructions: "read me", input, output, log: () => {} });
  for (const m of messages) input.write(`${typeof m === "string" ? m : JSON.stringify(m)}\n`);
  input.end();
  await done;
  // Calls run concurrently, so answers may come in any order; each carries its request's id.
  return lines.map((l) => JSON.parse(l)).sort((a, b) => (a.id ?? -1) - (b.id ?? -1));
}

describe("arguments are checked against the tool's schema", () => {
  it("accepts what the schema allows", () => {
    expect(check(SCHEMA, { code: "A-1", hops: 1, page: 2, boost: true })).toEqual([]);
  });
  it("refuses, by name, what it doesn't", () => {
    expect(check(SCHEMA, {})).toEqual(["`code` is required"]);
    expect(check(SCHEMA, { code: "A-1", hops: 3 })).toEqual(["`hops` must be one of 1, 2, not 3"]);
    expect(check(SCHEMA, { code: "A-1", page: 0 })).toEqual(["`page` must be at least 1"]);
    expect(check(SCHEMA, { code: "A-1", page: 1.5 })).toEqual(["`page` must be an integer, not 1.5"]);
    expect(check(SCHEMA, { code: 7 })).toEqual(["`code` must be a string, not 7"]);
    // An argument the tool doesn't take is refused, not ignored: ignoring it would answer a different question.
    expect(check(SCHEMA, { code: "A-1", k: 5 })[0]).toMatch(/`k` is not an argument of this tool; it takes code, hops, page, boost/);
  });
});

describe("the stdio transport", () => {
  it("negotiates a version, lists its tools, and answers a call with text and structured content", async () => {
    const out = await session([
      { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "c", version: "1" } } },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      { jsonrpc: "2.0", id: 2, method: "tools/list" },
      { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "echo", arguments: { code: "A-1" } } },
      { jsonrpc: "2.0", id: 4, method: "ping" },
    ]);
    expect(out.map((m) => m.id)).toEqual([1, 2, 3, 4]); // the notification has no answer
    expect(out[0].result).toMatchObject({ protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "t" }, instructions: "read me" });
    expect(out[1].result.tools.map((t) => t.name)).toEqual(["echo", "fail"]);
    expect(out[1].result.tools[0]).not.toHaveProperty("run");
    expect(out[2].result.structuredContent).toEqual({ got: { code: "A-1" } });
    expect(JSON.parse(out[2].result.content[0].text)).toEqual({ got: { code: "A-1" } });
    expect(out[3].result).toEqual({});
  });

  it("speaks an older client's version, without the fields that version lacks", async () => {
    const out = await session([
      { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } },
      { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "echo", arguments: { code: "A-1" } } },
    ]);
    expect(out[0].result.protocolVersion).toBe("2024-11-05");
    expect(out[1].result).not.toHaveProperty("structuredContent");
    // A version it doesn't know is answered with its own latest, which the client may then refuse.
    const [next] = await session([{ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "1999-01-01" } }]);
    expect(next.result.protocolVersion).toBe("2025-06-18");
  });

  it("reports a failed call to the model as an error result, with the reason", async () => {
    const out = await session([
      { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "fail", arguments: {} } },
      { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "echo", arguments: { code: "A-1", k: 5 } } },
    ]);
    expect(out[0].result).toEqual({ content: [{ type: "text", text: "fail: no document has code `X-1`" }], isError: true });
    expect(out[1].result.isError).toBe(true);
    expect(out[1].result.content[0].text).toMatch(/`k` is not an argument/);
  });

  it("refuses what isn't a call it serves, by name", async () => {
    const out = await session([
      "{not json",
      { jsonrpc: "2.0", id: 1, method: "resources/list" },
      { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "grep", arguments: {} } },
    ]);
    expect(out[0].error.code).toBe(-32700);
    expect(out[1].error).toMatchObject({ code: -32601 });
    expect(out[1].error.message).toMatch(/no method `resources\/list`/);
    expect(out[2].error).toMatchObject({ code: -32602, message: "no tool `grep`; there are echo, fail" });
  });
});
