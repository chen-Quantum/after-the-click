"""Check the published sweep, detector probabilities and Steane decoder on a CPU."""
import csv
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

import numpy as np

import benchmark as model

ROOT = Path(__file__).resolve().parent


def read_sweep(path):
    with path.open(encoding="utf-8", newline="") as fp:
        rows = csv.reader(fp)
        if next(rows) != ["kappa_tau", "physical_z", "steane_failure"]:
            raise ValueError("Unexpected sweep columns")
        return np.asarray(list(rows), dtype=float)


def hide_record(joint):
    """Keep the corrected channel but send the same flag on every trial."""
    merged = np.zeros_like(joint)
    merged[0] = joint.sum(axis=0)
    return merged


class DetectorTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.joints = np.stack(list(model.scatter()))

    def test_normalization_and_bin_order(self):
        self.assertEqual(self.joints.shape, (201, 3, 2))
        self.assertTrue(np.isfinite(self.joints).all())
        self.assertGreaterEqual(self.joints.min(), 0)
        np.testing.assert_allclose(self.joints.sum(axis=(1, 2)), 1, atol=1e-9, rtol=0)
        weight = self.joints.sum(axis=2)
        self.assertTrue(np.all(np.diff(weight[:, 0]) >= -1e-12))
        self.assertTrue(np.all(np.diff(weight[:, 1]) <= 1e-12))
        np.testing.assert_allclose(weight[:, 2], weight[0, 2], atol=1e-12, rtol=0)

    def test_exact_decoder_limits(self):
        # A flag that tells us the error exactly makes perfect recovery possible.
        known = np.array([[0.5, 0], [0, 0.5], [0, 0]])
        self.assertAlmostEqual(model.steane(known), 0)
        # Hiding the flag gives uniform independent phase errors.
        self.assertAlmostEqual(model.steane(hide_record(known)), 0.5)
        self.assertAlmostEqual(model.steane(np.array([[1., 0], [0, 0], [0, 0]])), 0)

    def test_timing_information_reverses_the_preference(self):
        physical, logical = (self.joints[np.flatnonzero(model.CUTS == cut).item()]
                             for cut in (6.6, -0.4))
        self.assertLess(physical[:, 1].sum(), logical[:, 1].sum())
        self.assertGreater(model.steane(physical), model.steane(logical))
        blind = [model.steane(hide_record(x)) for x in (physical, logical)]
        self.assertLess(blind[0], blind[1])
        np.testing.assert_allclose(blind, [0.0254595981, 0.0288534387], atol=1e-8, rtol=0)
        early, late = logical[:2]
        self.assertAlmostEqual(early.sum(), 0.04835412, delta=1e-8)
        self.assertAlmostEqual(early[1] / early.sum(), 0.21074591, delta=1e-8)
        self.assertAlmostEqual(late[1] / late.sum(), 0.01201452, delta=1e-8)

    def test_cli_matches_all_published_cuts(self):
        expected = read_sweep(ROOT / "default_sweep.csv")
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "sweep.csv"
            subprocess.run([sys.executable, str(ROOT / "benchmark.py"), "--csv", str(path)],
                           cwd=folder, check=True, capture_output=True, text=True)
            actual = read_sweep(path)
        self.assertEqual(actual.shape, (201, 3))
        np.testing.assert_array_equal(actual[:, 0], np.arange(-80, 121) / 10)
        np.testing.assert_allclose(actual, expected, atol=1e-8, rtol=0)
        physical, logical = actual[:, 1:].argmin(axis=0)
        self.assertEqual((actual[physical, 0], actual[logical, 0]), (6.6, -0.4))


if __name__ == "__main__":
    unittest.main()
