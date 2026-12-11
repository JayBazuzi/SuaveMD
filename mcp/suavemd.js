#!/usr/bin/env node
// An MCP server for Claude Code that edits the document open in the SuaveMD app,
// and pushes each `@ai` line written there to Claude as a channel event.
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

const app = "http://127.0.0.1:7465";

const server = new Server(
  { name: "suavemd", version: "0.1.0" },
  {
    capabilities: { tools: {}, experimental: { "claude/channel": {} } },
    instructions: [
      "The user is writing Markdown in the SuaveMD editor.",
      'A <channel source="suavemd"> event is an `@ai` line the user wrote in the document: an instruction to you about the document.',
      "Read the document with get_document, carry out the instruction with replace_text, and remove the @ai line (or the @ai part of it) in the same edit.",
      "Don't reply in the terminal unless the instruction is unclear.",
    ].join("\n"),
  },
);

const tools = [
  {
    name: "get_document",
    description: "Returns the Markdown document open in SuaveMD.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "replace_text",
    description:
      "Replaces text in the SuaveMD document. oldText must appear exactly once; include surrounding text to make it unique.",
    inputSchema: {
      type: "object",
      properties: { oldText: { type: "string" }, newText: { type: "string" } },
      required: ["oldText", "newText"],
    },
  },
];

server.setRequestHandler(ListToolsRequestSchema, () => ({ tools }));

server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
  try {
    const response =
      params.name === "get_document"
        ? await fetch(`${app}/document`)
        : await fetch(`${app}/replace`, { method: "POST", body: JSON.stringify(params.arguments) });
    return { content: [{ type: "text", text: await response.text() }], isError: !response.ok };
  } catch {
    return { content: [{ type: "text", text: "SuaveMD isn't running." }], isError: true };
  }
});

await server.connect(new StdioServerTransport());

async function forwardInstructions() {
  for (;;) {
    try {
      const response = await fetch(`${app}/events`);
      let buffer = "";
      for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
        buffer += chunk;
        const events = buffer.split("\n\n");
        buffer = events.pop();
        for (const event of events) {
          const { line, text } = JSON.parse(event.replace(/^data: /, ""));
          await server.notification({
            method: "notifications/claude/channel",
            params: { content: text, meta: { line: String(line + 1) } },
          });
        }
      }
    } catch {
      // SuaveMD isn't running yet, or closed; try again.
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

forwardInstructions();
