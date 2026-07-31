export function extractImports(rootNode, filePath, projectName) {
    const imports = [];

    function walk(node) {
        if (node.type === "import_statement") {
            processESImport(node);
        }

        if (node.type === "variable_declarator") {
            processRequire(node);
        }

        for (const child of node.namedChildren) {
            walk(child);
        }
    }

    function processESImport(node) {
        const sourceNode = node.childForFieldName("source");

        if (!sourceNode) {
            return;
        }

        const source = stripQuotes(sourceNode.text);

        for (const child of node.namedChildren) {
            if (child.type === "import_clause") {
                extractImportClause(child, source, node);
            }
        }
    }

    function extractImportClause(clause, source, node) {
        for (const child of clause.namedChildren) {

            if (child.type === "identifier") {
                addImport(
                    child.text,
                    "default",
                    source,
                    node
                );
            }

            if (child.type === "named_imports") {
                for (const specifier of child.namedChildren) {
                    if (specifier.type !== "import_specifier") {
                        continue;
                    }

                    const nameNode =
                        specifier.childForFieldName("name");

                    const aliasNode =
                        specifier.childForFieldName("alias");

                    if (!nameNode) {
                        continue;
                    }

                    addImport(
                        aliasNode?.text ?? nameNode.text,
                        nameNode.text,
                        source,
                        node
                    );
                }
            }

            if (child.type === "namespace_import") {
                const nameNode =
                    child.namedChildren.find(
                        n => n.type === "identifier"
                    );

                if (nameNode) {
                    addImport(
                        nameNode.text,
                        "*",
                        source,
                        node
                    );
                }
            }
        }
    }

    function processRequire(node) {
        const nameNode = node.childForFieldName("name");
        const valueNode = node.childForFieldName("value");

        if (
            !nameNode ||
            !valueNode ||
            valueNode.type !== "call_expression"
        ) {
            return;
        }

        const fn =
            valueNode.childForFieldName("function");

        if (!fn || fn.text !== "require") {
            return;
        }

        const args =
            valueNode.childForFieldName("arguments");

        if (!args || args.namedChildren.length === 0) {
            return;
        }

        const sourceNode = args.namedChildren[0];

        if (sourceNode.type !== "string") {
            return;
        }

        const source = stripQuotes(sourceNode.text);

        addImport(
            nameNode.text,
            "*",
            source,
            node
        );
    }

    function addImport(localName, importedName, source, node) {
        imports.push({
            projectName,
            filePath,
            localName,
            importedName,
            source,
            line: node.startPosition.row + 1
        });
    }

    walk(rootNode);

    return imports;
}

function stripQuotes(text) {
    if (
        (text.startsWith('"') && text.endsWith('"')) ||
        (text.startsWith("'") && text.endsWith("'")) ||
        (text.startsWith("`") && text.endsWith("`"))
    ) {
        return text.slice(1, -1);
    }

    return text;
}