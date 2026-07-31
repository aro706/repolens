export function extractSymbols(rootNode, filePath, projectName) {
    const symbols = [];

    function addSymbol(name, qualifiedName, type, node, exported = false) {
        if (!name || !node) {
            return;
        }

        symbols.push({
            projectName,
            filePath,
            name,
            qualifiedName,
            type,
            startLine: node.startPosition.row + 1,
            endLine: node.endPosition.row + 1,
            exported
        });
    }

    function walk(node, currentClass = null, isExported = false) {
        let className = currentClass;
        let exported = isExported;

        if (node.type === "export_statement") {
            exported = true;
        }

        if (node.type === "function_declaration") {
            const nameNode = node.childForFieldName("name");

            if (nameNode) {
                addSymbol(
                    nameNode.text,
                    nameNode.text,
                    "function",
                    node,
                    exported
                );
            }
        }

        if (node.type === "variable_declarator") {
            const nameNode = node.childForFieldName("name");
            const valueNode = node.childForFieldName("value");

            if (nameNode) {
                const isFunction =
                    valueNode?.type === "arrow_function" ||
                    valueNode?.type === "function_expression";

                addSymbol(
                    nameNode.text,
                    nameNode.text,
                    isFunction ? "function" : "variable",
                    node,
                    exported
                );
            }
        }

        if (node.type === "class_declaration") {
            const nameNode = node.childForFieldName("name");

            if (nameNode) {
                className = nameNode.text;

                addSymbol(
                    className,
                    className,
                    "class",
                    node,
                    exported
                );
            }
        }

        if (node.type === "method_definition") {
            const nameNode = node.childForFieldName("name");

            if (nameNode) {
                const name = nameNode.text;

                const qualifiedName = currentClass
                    ? `${currentClass}.${name}`
                    : name;

                addSymbol(
                    name,
                    qualifiedName,
                    "method",
                    node,
                    exported
                );
            }
        }

        for (const child of node.namedChildren) {
            walk(child, className, exported);
        }
    }

    walk(rootNode);

    return symbols;
}