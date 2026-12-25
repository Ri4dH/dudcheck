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
