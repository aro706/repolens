export function extractCalls(rootNode, filePath, projectName) {
    const calls = [];

    function walk(node, currentCaller = null, currentClass = null) {
        let caller = currentCaller;
        let className = currentClass;

        if (node.type === "class_declaration") {
            const nameNode = node.childForFieldName("name");

            if (nameNode) {
                className = nameNode.text;
            }
        }

        if (node.type === "function_declaration") {
            const nameNode = node.childForFieldName("name");

            if (nameNode) {
                caller = nameNode.text;
            }
        }

        if (node.type === "variable_declarator") {
            const nameNode = node.childForFieldName("name");
            const valueNode = node.childForFieldName("value");

            if (
                nameNode &&
                (
                    valueNode?.type === "arrow_function" ||
                    valueNode?.type === "function_expression"
                )
            ) {
                caller = nameNode.text;
            }
        }

        if (node.type === "method_definition") {
            const nameNode = node.childForFieldName("name");

            if (nameNode) {
                caller = className
                    ? `${className}.${nameNode.text}`
                    : nameNode.text;
            }
        }

        if (node.type === "call_expression" && caller) {
            const functionNode =
                node.childForFieldName("function");

            if (functionNode) {
                calls.push({
                    projectName,
                    filePath,
                    caller,
                    callee: functionNode.text,
                    line: node.startPosition.row + 1
                });
            }
        }

        for (const child of node.namedChildren) {
            walk(child, caller, className);
        }
    }

    walk(rootNode);

    return calls;
}