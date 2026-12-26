### Fixed

- A file mantle writes links a bare code that sits inside brackets (`[rests_on DP-001]`, `[DP-001]`), as luria's `link --fix` does. It used to leave the code before a `]` bare, so on nucleation's line and work pages every relation summary ended in a bare code, which gave 7,811 `luria lint` findings. A reference definition's label (`[DP-001]: url`) stays as written.
- `tests/reference-vectors.json` holds mantle's rebase and luria's linker to the same cases, one test on each side.
