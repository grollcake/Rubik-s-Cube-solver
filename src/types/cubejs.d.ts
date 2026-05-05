declare module 'cubejs' {
  export default class Cube {
    static initSolver(): void;
    static fromString(s: string): Cube;
    constructor();
    solve(maxDepth?: number): string;
    asString(): string;
    move(s: string): Cube;
  }
}
