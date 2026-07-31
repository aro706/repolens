export class RepositoryError extends Error {

    constructor(message, code = "REPOSITORY_ERROR") {
        super(message);

        this.name = "RepositoryError";
        this.code = code;
    }

}

export class ProjectNotFoundError extends RepositoryError {

    constructor(projectName) {
        super(
            `Project '${projectName}' not found.`,
            "PROJECT_NOT_FOUND"
        );
    }

}

export class InvalidQueryError extends RepositoryError {

    constructor() {
        super(
            "Search query cannot be empty.",
            "INVALID_QUERY"
        );
    }

}

export class SymbolNotFoundError extends RepositoryError {

    constructor(symbol) {
        super(
            `Symbol '${symbol}' not found.`,
            "SYMBOL_NOT_FOUND"
        );
    }

}