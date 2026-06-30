import "dotenv/config";
import * as readline from "node:readline/promises";
import { parseOpenAPISpec } from "../parser/openapi.js";
import { ToolRegistry } from "../registry/toolRegistry.js";
import { Agent } from "../agent/agent.js";

function parseArgs(): { specPath: string } {
  const args = process.argv.slice(2);
  const specIndex = args.indexOf("--spec");
  if (specIndex === -1 || !args[specIndex + 1]) {
    console.error("Usage: npx tsx src/cli/index.ts --spec <path-to-openapi-spec>");
    process.exit(1);
  }
  return { specPath: args[specIndex + 1] };
}

async function main(): Promise<void> {
  const { specPath } = parseArgs();

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    console.error("Error: OPENAI_API_KEY is not set. Copy .env.example to .env and fill it in.");
    process.exit(1);
  }

  console.log(`\nLoading API spec: ${specPath}`);
  let endpoints;
  try {
    endpoints = await parseOpenAPISpec(specPath);
  } catch (err) {
    console.error("Failed to parse OpenAPI spec:", (err as Error).message);
    process.exit(1);
  }

  if (endpoints.length === 0) {
    console.error("No endpoints found in the spec.");
    process.exit(1);
  }

  const registry = new ToolRegistry(endpoints);
  const agent = new Agent({ apiKey, registry });

  console.log(`\nLoaded ${endpoints.length} endpoint(s):`);
  console.log(registry.summary());
  console.log('\nType your query and press Enter. Type "exit" or Ctrl+C to quit.\n');

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  rl.on("close", () => {
    console.log("\nGoodbye!");
    process.exit(0);
  });

  while (true) {
    let input: string;
    try {
      input = await rl.question("You: ");
    } catch {
      break;
    }

    const trimmed = input.trim();
    if (!trimmed) continue;
    if (trimmed.toLowerCase() === "exit" || trimmed.toLowerCase() === "quit") {
      rl.close();
      break;
    }

    if (trimmed.toLowerCase() === "/reset") {
      agent.resetHistory();
      console.log("Agent: Conversation history cleared.\n");
      continue;
    }

    process.stdout.write("Agent: ");
    try {
      const reply = await agent.chat(trimmed);
      console.log(reply + "\n");
    } catch (err) {
      console.error("Error:", (err as Error).message, "\n");
    }
  }
}

main();
