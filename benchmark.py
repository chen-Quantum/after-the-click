"""After the Click | Chen Gadi
Run with Python 3, NumPy and SciPy: python benchmark.py

A single photon scatters from a spin-dependent cavity. Scan 201 detector
cut times. For each cut, give the early, late and no-click outcomes their
own phase correction. Compare the physical Z error with one round of ideal
Steane decoding. The spins are independent, with independent X twirling.
Both risks count every trial. All rates are in units of the cavity energy
decay rate kappa, all times in units of 1/kappa. This is a simulation.
"""
import argparse
import csv
from itertools import product

import numpy as np
from scipy.integrate import solve_ivp

SIGMA, DELTA, G, GAMMA, ETA = 2., 2., 1., .15, .96
DT = .025
CUTS = np.arange(-80, 121) / 10


def pulse(t):
    """Unit-area intensity with standard deviation SIGMA."""
    return (2 * np.pi * SIGMA**2)**(-.25) * np.exp(-.25 * (t / SIGMA)**2)


def scatter():
    """One excitation, cavity on resonance, atom detuned by DELTA."""
    def rhs(t, state):
        dark, bright, atom = state
        drive = np.sqrt(ETA) * pulse(t)
        return [drive - dark / 2,
                drive - bright / 2 - 1j * G * atom,
                -(GAMMA / 2 + 1j * DELTA) * atom - 1j * G * bright]

    t = np.arange(-960, 4801) * DT  # -24 to 120, including the decay tail
    sol = solve_ivp(rhs, (t[0], t[-1]), np.zeros(3, complex), t_eval=t,
                    method='DOP853', max_step=.25, rtol=1e-11, atol=1e-13)
    if not sol.success:
        raise RuntimeError(sol.message)
    atom = sol.y[2]
    r0, r1 = pulse(t) - np.sqrt(ETA) * sol.y[:2]
    l0, l1 = np.sqrt(1 - ETA) * sol.y[:2]
    # Reflection is detected perfectly. Internal loss and spontaneous
    # emission are separate unobserved modes. Only spin 1 emits freely.
    for flux in (abs(r0)**2 + abs(l0)**2,
                 abs(r1)**2 + abs(l1)**2 + GAMMA * abs(atom)**2):
        np.testing.assert_allclose(DT * flux.sum(), 1., rtol=1e-9)

    # Each row holds mean population weight w and coherence c in the Z
    # target frame. A sample exactly on the cut contributes half to each bin.
    clicks = DT * np.column_stack(((abs(r0)**2 + abs(r1)**2) / 2, -r0 * r1.conj()))
    missed = DT * np.array([((abs(l0)**2 + abs(l1)**2 + GAMMA * abs(atom)**2) / 2).sum(),
                            -(l0 * l1.conj()).sum()])
    prefix = clicks.cumsum(axis=0)
    for cut in CUTS:
        j = round((cut - t[0]) / DT)
        early = prefix[j] - clicks[j] / 2
        w, c = np.array([early, prefix[-1] - early, missed]).T
        # Phase alignment makes c real and positive. Averaging X conjugation
        # makes each flag state-independent. Columns give P(flag,I), P(flag,Z).
        joint = np.column_stack((w.real + abs(c), w.real - abs(c))) / 2
        if np.any(joint < 0):
            raise ArithmeticError('Unphysical branch weights')
        yield joint


# Enumerate every ordered record and every Z pattern. H columns are 001..111.
RECORDS = np.array(list(product(range(3), repeat=7)))
ERRORS = np.array(list(product(range(2), repeat=7)))
SYNDROME = np.bitwise_xor.reduce(ERRORS * np.arange(1, 8), axis=1)
PARITY = ERRORS.sum(axis=1) % 2
ORDER = np.argsort(2 * SYNDROME + PARITY)


def steane(joint):
    """At fixed syndrome, even and odd errors form the two logical classes."""
    mass = np.ones((len(RECORDS), 1))
    for flags in RECORDS.T:
        # Append one binary error bit to every prefix, in product() order.
        mass = (mass[:, :, None] * joint[flags, None, :]).reshape(len(flags), -1)
    # For each record and syndrome, sum the 8 stabilizer-equivalent errors
    # per class. Correct the heavier class and count the lighter one as loss.
    classes = mass[:, ORDER].reshape(len(RECORDS), 8, 2, 8).sum(axis=-1)
    np.testing.assert_allclose(classes.sum(), 1., rtol=1e-8)
    return classes.min(axis=-1).sum()


def main():
    parser = argparse.ArgumentParser(description="Compute the default detector sweep.")
    parser.add_argument("--csv", metavar="PATH", help="Write all 201 cuts to CSV.")
    args = parser.parse_args()
    risks = np.array([(p[:, 1].sum(), steane(p)) for p in scatter()])
    if args.csv:
        with open(args.csv, "w", newline="", encoding="utf-8") as out:
            rows = csv.writer(out, lineterminator="\n")
            rows.writerow(("kappa_tau", "physical_z", "steane_failure"))
            for cut, (p, q) in zip(CUTS, risks):
                rows.writerow((f"{cut:.1f}", f"{p:.10f}", f"{q:.10f}"))
    physical, logical = risks.argmin(axis=0)
    print('Objective    cut    physical Z    logical failure')
    for label, i in [('Physical', physical), ('Steane', logical)]:
        print(f'{label:9s} {CUTS[i]:6.1f}    {risks[i, 0]:.8f}       {risks[i, 1]:.8f}')
    dp, dl = risks[logical] / risks[physical] - 1
    print(f'At the Steane optimum relative to the physical optimum: '
          f'physical {dp:+.2%}, logical {dl:+.2%}')


if __name__ == '__main__':
    main()
