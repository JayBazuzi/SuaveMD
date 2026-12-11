import { ipcMain } from "electron";
import http from "node:http";

/** Where the SuaveMD MCP server (mcp/suavemd.js) reaches the app. */
export const aiBridgePort = 7465;

/**
 * A local HTTP server that lets an AI agent read and edit the open document:
 * GET /document, POST /replace with {oldText, newText}, and GET /events, a stream of `@ai` instructions.
 */
export function startAiBridge(window) {
  let markdown = "";
  const eventStreams = new Set();

  ipcMain.on("ai:document", (_event, text) => (markdown = text));
  ipcMain.on("ai:instruction", (_event, instruction) => {
    for (const stream of eventStreams) stream.write(`data: ${JSON.stringify(instruction)}\n\n`);
  });

  const server = http.createServer(async (request, response) => {
    const local = /^(127\.0\.0\.1|localhost):\d+$/.test(request.headers.host ?? "");
    if (!local || request.headers.origin) return send(response, 403, "Forbidden");
    if (request.method === "GET" && request.url === "/document") return send(response, 200, markdown);
    if (request.method === "GET" && request.url === "/events") {
      response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
      eventStreams.add(response);
      request.on("close", () => eventStreams.delete(response));
      return;
    }
    if (request.method === "POST" && request.url === "/replace") {
      const { oldText, newText } = JSON.parse(await readBody(request));
      const from = markdown.indexOf(oldText);
      if (from < 0) return send(response, 409, "oldText was not found in the document.");
      if (markdown.indexOf(oldText, from + 1) >= 0)
        return send(response, 409, "oldText appears more than once; include more context.");
      markdown = markdown.slice(0, from) + newText + markdown.slice(from + oldText.length);
      window.webContents.send("ai:replace", { oldText, newText });
      return send(response, 200, "Replaced.");
    }
    send(response, 404, "Not found");
  });
  server.on("error", (error) => console.error(`AI bridge: ${error.message}`));
  server.listen(aiBridgePort, "127.0.0.1");
}

function send(response, status, text) {
  response.writeHead(status, { "content-type": "text/plain; charset=utf-8" });
  response.end(text);
}

async function readBody(request) {
  let body = "";
  for await (const chunk of request) body += chunk;
  return body;
}
