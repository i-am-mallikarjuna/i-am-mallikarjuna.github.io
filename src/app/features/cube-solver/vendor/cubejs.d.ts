interface CubeJs {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];
  solve(maxDepth?: number): string;
}

interface CubeJsStatic {
  initSolver(): void;
  fromString(facelets: string): CubeJs;
}

declare const Cube: CubeJsStatic;
export default Cube;
