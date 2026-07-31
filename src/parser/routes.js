const HTTP_METHODS = new Set([
    "get",
    "post",
    "put",
    "patch",
    "delete"
]);

export function extractRoutes(rootNode, filePath, projectName) {
    const routes = [];

    function walk(node) {
        if (node.type === "call_expression") {
            processCall(node);
        }

        for (const child of node.namedChildren) {
            walk(child);
        }
    }

    function processCall(node) {
        const fn = node.childForFieldName("function");

        if (!fn || fn.type !== "member_expression") {
            return;
        }

        const objectNode = fn.childForFieldName("object");
        const propertyNode = fn.childForFieldName("property");

        if (!objectNode || !propertyNode) {
            return;
        }

        const object = objectNode.text;
        const method = propertyNode.text.toLowerCase();

        if (!HTTP_METHODS.has(method)) {
            return;
        }

        if (!isRouter(object)) {
            return;
        }

        const argsNode = node.childForFieldName("arguments");

        if (!argsNode) {
            return;
        }

        const args = argsNode.namedChildren;

        if (args.length < 2) {
            return;
        }

        const pathNode = args[0];

        if (!isStaticString(pathNode)) {
            return;
        }

        const routePath = stripQuotes(pathNode.text);

        if (!routePath.startsWith("/")) {
            return;
        }

        const handlerNode = args[args.length - 1];

        routes.push({
            projectName,
            filePath,
            method: method.toUpperCase(),
            path: routePath,
            handler: getHandler(handlerNode),
            line: node.startPosition.row + 1
        });
    }

    walk(rootNode);

    return routes;
}

function isRouter(name) {
    return (
        name === "app" ||
        name === "router" ||
        name.endsWith("Router")
    );
}

function isStaticString(node) {
    if (node.type === "string") {
        return true;
    }

    if (node.type === "template_string") {
        return !node.namedChildren.some(
            child => child.type === "template_substitution"
        );
    }

    return false;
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

function getHandler(node) {
    if (!node) {
        return null;
    }

    if (
        node.type === "arrow_function" ||
        node.type === "function_expression"
    ) {
        return "<inline>";
    }

    return node.text;
}