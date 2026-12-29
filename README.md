# After the Click

**[Project page & video](https://chengadi.science/projects/after-the-click/)** · **[Interactive demo](https://chengadi.science/projects/after-the-click/#lab)** · [Results & scope](https://chengadi.science/projects/after-the-click/#results)

[Compare two detector cuts](https://chengadi.science/after-the-click/#compare-cuts) · [Python model](benchmark.py) · [All 201 detector settings](default_sweep.csv)

**Can a higher physical error rate give you a more reliable logical qubit?** I simulated a photon reflecting from a cavity containing a single atom. The detector labels each trial early, late or no click. Moving the boundary between early and late changes both the error rate and what the decoder knows about each spin.

| What I minimized | Cut $\kappa\tau$ | Physical Z error | Steane failure |
| --- | ---: | ---: | ---: |
| Single-spin error | 6.6 | 3.808% | 2.272% |
| Logical failure | -0.4 | 4.080% | 1.915% |

At the second cut, early clicks account for only **4.84%** of trials, but the conditional Z error on those spins is **21.07%**, compared with **1.20%** after a late click. That tells the decoder which spins deserve less trust. Logical failure drops by 0.356 percentage points, or 15.68% relative to the first setting.

To isolate the role of the record, keep the phase corrections and hide the three labels from the decoder. Comparing the same two settings now gives **2.546%** and **2.885%** logical failure, respectively. The preference reverses. [The tests reproduce this comparison](test_benchmark.py).

![Concept illustration of a single atom inside a cavity](cavity.webp)

## Run the simulation

From the repository root, use Python 3.12 on a CPU.

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python benchmark.py --csv sweep.csv
python -m unittest -v
```

The first command after installation computes both minima and writes a fresh CSV. The tests independently compare all 201 settings against [default_sweep.csv](default_sweep.csv) with an absolute tolerance of 1e-8 in probability. The stored columns are the dimensionless cut, physical Z probability and logical failure probability.

To try the interactive controls locally, run `python -m http.server 8000 --bind 127.0.0.1` and open [the demo](http://127.0.0.1:8000/). Pin the current cut as A and move the slider to compare it with B in percentage points. The browser also lets you vary the pulse width, detuning, detector efficiency and jitter. [ramsey.json](ramsey.json) contains synthetic calibration data for a separate example.

### Check the browser export

After generating `sweep.csv` above, run the optional browser test from the same directory.

```bash
python -m pip install playwright==1.62.0
python -m playwright install --only-shell chromium
python check_demo.py
```

If you already have Chromium, you can skip the browser download and set `CHROMIUM_PATH` to the executable's absolute path.

The test opens the local page in headless Chromium, clicks Export and checks all 201 cuts in order. It compares the demo's `physical_Z` and `logical_failure` with Python's `physical_z` and `steane_failure` to within 1e-8 in absolute probability. It also checks both minimum buttons and the reset control. This comparison covers the default Steane example with pulse width 2, detuning 2, efficiency 1 and zero jitter.

## What the decoder sees

The simulation integrates the single-excitation cavity equations, applies a phase correction for each outcome and averages over independent X conjugations. The resulting table contains the joint probabilities of each detector flag and either I or Z. No-click trials count in both reported risks.

For each cut, the Python code enumerates all 2,187 seven-spin detector records and 128 phase-error patterns. At a fixed record and Steane syndrome, it adds up the probability of each of the two logical classes. The decoder chooses the heavier class. Summing the lighter class over all records and syndromes gives the logical failure probability.

The default setting was selected after exploring parameters. The calculation assumes independent spins, ideal detection of reflected photons, perfect phase feedback and one ideal round of Steane decoding. Internal cavity loss and spontaneous emission are included. The minima are specific to a grid with spacing 0.1 in units of the inverse cavity energy decay rate. These are simulation results with no hardware measurements or fault-tolerance threshold estimate.

## Run the interactive preview

Compare detector time cuts in the [browser demo](https://chengadi.science/projects/after-the-click/#lab).
To run the same controls locally, start `python3 -m http.server 8000 --bind 127.0.0.1` in the repository root and open [the local preview](http://127.0.0.1:8000/demo/).
The [interactive module](demo/lab.js) runs in your browser.
