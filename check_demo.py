"""Compare the demo's own CSV and cut controls with benchmark.py --csv sweep.csv."""

import csv
import os
from pathlib import Path
import unittest

from playwright.sync_api import sync_playwright


def read_rows(path):
    with path.open(encoding="utf-8", newline="") as stream:
        return list(csv.DictReader(stream))


class DemoTest(unittest.TestCase):
    def test_default_sweep(self):
        reference = read_rows(Path("sweep.csv"))
        self.assertEqual(len(reference), 201)
        minima = [
            float(min(reference, key=lambda row: float(row[key]))["kappa_tau"])
            for key in ("physical_z", "steane_failure")
        ]
        self.assertEqual(minima, [6.6, -0.4])
        physical, logical = minima

        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
            page = browser.new_page()
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.goto(Path(__file__).with_name("index.html").resolve().as_uri())

            def check_cut(expected):
                self.assertEqual(int(page.input_value("#time")) / 10, expected)
                label = page.inner_text("#cut").replace("−", "-")
                self.assertEqual(float(label), expected)

            check_cut(logical)
            with page.expect_download() as download:
                page.click("#csv")
            rows = read_rows(download.value.path())
            self.assertEqual(len(rows), 201)
            fields = {"physical_Z": "physical_z", "logical_failure": "steane_failure"}
            worst = dict.fromkeys(fields, 0.0)
            for i, (row, ref) in enumerate(zip(rows, reference, strict=True)):
                cut = (i - 80) / 10
                with self.subTest(cut=cut):
                    self.assertEqual(float(ref["kappa_tau"]), cut)
                    self.assertEqual(float(row["kappa_tau"]), cut)
                    self.assertEqual(row["code"], "steane")
                    controls = ("sigma", "delta", "efficiency", "jitter")
                    self.assertEqual([float(row[k]) for k in controls], [2, 2, 1, 0])
                    for key, column in fields.items():
                        actual, expected = float(row[key]), float(ref[column])
                        self.assertTrue(0 <= actual <= 1 and 0 <= expected <= 1, key)
                        error = abs(actual - expected)
                        self.assertLessEqual(error, 1e-8, key)
                        worst[key] = max(worst[key], error)

            change = page.locator("#cutPairRows .deltaRow td")
            self.assertEqual(change.all_inner_texts(), ["+0.272 pp", "−0.356 pp"])
            page.click("#bestP")
            check_cut(physical)
            self.assertEqual(change.all_inner_texts(), ["0.000 pp", "0.000 pp"])
            page.click("#bestL")
            check_cut(logical)
            page.locator("#time").press("Home")
            page.locator("#pinCut").press("Enter")
            page.locator("#time").press("ArrowRight")
            check_cut(-7.9)
            self.assertEqual(change.all_inner_texts(), ["−0.000076 pp", "−0.000116 pp"])
            changed = {"family": "rep3", "sigma": "1", "delta": "0", "eff": ".5"}
            for control, value in changed.items():
                page.select_option("#" + control, value)
            page.click("#bestP")
            page.click("#reset")
            check_cut(logical)
            self.assertEqual(change.all_inner_texts(), ["+0.272 pp", "−0.356 pp"])
            with page.expect_download() as reset:
                page.click("#csv")
            self.assertEqual(read_rows(reset.value.path()), rows)
            self.assertEqual(errors, [])
            browser.close()
            print("Maximum absolute errors for valid comparisons", worst)


if __name__ == "__main__":
    unittest.main()
