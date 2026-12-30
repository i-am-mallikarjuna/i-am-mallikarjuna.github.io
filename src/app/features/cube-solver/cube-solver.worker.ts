/// <reference lib="webworker" />

import { ScanError, initSolver, solve4x4 } from './solver4';

// Builds the solver tables as soon as the page opens, so the solve itself is quick.
initSolver();

addEventListener('message', ({ data }: MessageEvent<number[]>) => {
  try {
    postMessage({ result: solve4x4(data) });
  } catch (e) {
    postMessage({ error: e instanceof ScanError ? e.message : 'Something went wrong while solving. Please check the colours.' });
  }
});
