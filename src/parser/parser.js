import { Parser, Language } from "web-tree-sitter";
import fs from "node:fs";
import path from "node:path";

let parser = null;

export async function initParser() {
    if (parser) {
        return parser;
    }

    await Parser.init();

    const wasmPath = path.resolve(
        "node_modules",
        "tree-sitter-javascript",
        "tree-sitter-javascript.wasm"
    );

    if (!fs.existsSync(wasmPath)) {
        throw new Error(
            `Tree-sitter JavaScript grammar not found at:\n${wasmPath}`
        );
    }

    const language = await Language.load(wasmPath);

    parser = new Parser();
    parser.setLanguage(language);

    return parser;
}

export function parseSource(source) {
    if (!parser) {
        throw new Error(
            "Parser has not been initialized. Call initParser() first."
        );
    }

    return parser.parse(source);
}