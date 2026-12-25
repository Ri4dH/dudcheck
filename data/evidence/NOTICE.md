# Notices for imported evidence

Licenses of the sources our evidence files copy from.

## skill-placebo

- Source: <https://github.com/simonether/skill-placebo>, commit `caeb74c060f5c9523d101abc926b5a309f85d693` (v0.1.1).
- Taken from it: the measured numbers and setup in every file here whose name starts with `skill-placebo-v0.1.1--`, from `results/main/claude-code.json`, `skills.lock.json` (the tested plugins' commits) and `METHOD.md` (the effort level).
- Not from it: `subject.version`, which comes from each plugin's own manifest at the tested commit.
- Changed: numbers are rounded, and the layout is ours. The `notes` summarise limits the study states and quote its verdicts, and one gives our own finding about its cache write price. dudcheck's own verdicts aren't the study's; they are calculated from the numbers.

```
MIT License

Copyright (c) 2026 Simon Sudarushkin

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## skill-bench

- Source: <https://github.com/Ajax-1/skill-bench>, commit `df1af9eedef41ee60f0dc2ddb5efe766a8d68986`.
- Taken from it: the measured numbers and setup in every file here whose name starts with `skill-bench-v1--`, from `results/v1-haiku/leaderboard.json` and `results/v1-haiku/manifest.json`.
- Not from it: `subject.version`, which we checked in each plugin's own manifest at the tested commit.
- Changed: numbers are rounded, and the layout is ours. Pass rates are per task, worked out from the published difference. The `notes` summarise limits the study states and add our own findings about its sample. dudcheck's verdicts are calculated from the numbers and aren't the study's.

```
MIT License

Copyright (c) 2026 skillbench contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## JetBrains AI Blog

No license found, so nothing is copied. `jetbrains-ponytail--claude-sonnet-5--none.json` cites numbers from "Ponytail Skill for Claude Code: Does It Really Cut Agent Code by 54%?" by Denis Shiryaev and links to it. The notes are our summary. The ratio 0.897 is our conversion of the published 10.3% median saving.

## gstack-evals

- Source: <https://github.com/garrytan/gstack-evals>, commit `f593b559e9ebdc22d131d5a132d1b5369c18fb5d`.
- Taken from it: the measured numbers and setup in every file here whose name starts with `gstack-evals-skill-pack-h2h--`, from `stage2-analysis.json` and `session-records.jsonl` (skill-pack head-to-head, 2026-11-19) and `arms-pins.json` (its plan).
- Not from it: plugin names and versions, which we checked in each plugin's own manifest at the tested commit.
- Changed: numbers are rounded, and the layout is ours. The cost ratio is our division of two published averages. The `notes` summarise limits the study and its correction state, and add our own findings. dudcheck's verdicts are calculated from the numbers and aren't the study's.

```
MIT License

Copyright (c) 2026 Garry Tan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## TokenTrial

- Source: <https://github.com/bishtashish708/tokentrial>, commit `3ae22864e90e5444940a9bf2bde29f9ba9427e29`.
- Taken from it: the measured numbers and setup in every file here whose name starts with `tokentrial-v0.3--`, from `results/v0.3-sonnet/summary.json`, `results/v0.3-sonnet/raw/records.jsonl` (versions and dates) and `src/tokentrial/tools.py` (the tested commit).
- Not from it: `subject.version`, which we checked in the plugin's own manifest at the tested commit.
- Changed: numbers are rounded, relative changes are turned into ratios, and the layout is ours. Pass rates are worked out from the published counts. The `notes` summarise limits the study states and add our own calculation of plain cost per run. dudcheck's verdicts are calculated from the numbers and aren't the study's.

```
MIT License

Copyright (c) 2026 Ashish Bisht

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## TokenBench

- Source: "TokenBench" by TokenBench, <https://tokenbench.app>, from <https://github.com/tokenbench-app/TokenBench>, commit `e2b92250d0dfb5059e58ef978972867f38326887`.
- License: the study's `results/` folder is under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/) ([legal code](https://creativecommons.org/licenses/by/4.0/legalcode)), as its `LICENSE-DATA.md` says. It is provided as is, without warranties of any kind.
- Taken from it: the measured numbers in every file here whose name starts with `tokenbench-2026-10--`, from `results/results_all.json`.
- Not from that folder: the model, effort level and plugin setup, which are facts from `harness/agents/`; the run dates, limits and dropped runs, which we summarise from `README.md` and `METHODOLOGY.md`; and full commits and `subject.version`, which we checked in each plugin's repo. No code is copied.
- Changed: we selected two of the four tools, turned percentages into ratios and rates, worked out the pass-rate differences, and used our own layout. The `notes` are ours. dudcheck's verdicts are calculated from the numbers. They aren't the study's, and TokenBench doesn't endorse dudcheck.

## prompt-compresor-benchmark

- Source: <https://github.com/tangero/prompt-compresor-benchmark>, commit `b88b9e8301474c7c880254d52262699fc939ec5c`.
- No license was found, so we cite its numbers and link to it. No files or text are copied.
- Cited: the measured numbers and setup in every file here whose name starts with `prompt-compresor-2026-10--`, from `analysis/out/summary.csv` and `results.jsonl`.
- Not from it: `subject.version`, which we checked in each plugin's own manifest at the tested commit.
- Changed: percentages are given as ratios and rounded. The `notes` are in our own words. dudcheck's verdicts are calculated from the numbers and aren't the study's.
