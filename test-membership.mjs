import { chromium } from "playwright-core";
import { build } from "esbuild";
import assert from "node:assert/strict";
const mock =
  "export const Capacitor={getPlatform:()=> 'android'}; export const Purchases=window.store";
const b = await build({
  stdin: {
    contents:
      'import React from "react";import {createRoot} from "react-dom/client"; import Plans from "./src/Plans.jsx";createRoot(document.getElementById("root")).render(<Plans/>)',
    resolveDir: process.cwd(),
    loader: "jsx",
  },
  plugins: [
    {
      name: "fixture",
      setup(b) {
        b.onResolve(
          { filter: /^@(capacitor\/core|revenuecat\/purchases-capacitor)$/ },
          () => ({ namespace: "test", path: "native" }),
        );
        b.onLoad({ filter: /.*/, namespace: "test" }, () => ({
          contents: mock,
        }));
      },
    },
  ],
  define: {
    "import.meta.env.VITE_RC_ANDROID_KEY": '"test_fixture"',
    "import.meta.env.VITE_RC_IOS_KEY": '""',
  },
  bundle: true,
  format: "iife",
  write: false,
});
const browser = await chromium.launch({
  executablePath:
    "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
});
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(25000);
  await p.route("**/*", (r) => r.abort());
  await p.setContent('<div id="root"></div>');
  await p.evaluate(() => {
    const availablePackages = ["basic", "standard", "premium"].flatMap((tier) =>
      ["monthly", "annual"].map((period) => ({
        identifier: tier + "_" + period,
        product: {
          priceString: period === "monthly" ? "$1.23" : "$12.34",
          title: tier,
        },
      })),
    );
    window.historyLog = [];
    window.info = (willRenew) => ({
      entitlements: {
        active: { standard: { willRenew, expirationDate: "2030-07-21" } },
      },
    });
    window.store = {
      configure: async () => {},
      getCustomerInfo: async () => ({ customerInfo: {} }),
      getOfferings: async () => ({ current: { availablePackages } }),
      purchasePackage: async ({ aPackage }) => {
        window.historyLog.push(aPackage.identifier);
        return { customerInfo: info(true) };
      },
      restorePurchases: async () => ({ customerInfo: info(false) }),
      addCustomerInfoUpdateListener: async (cb) => {
        window.refresh = cb;
        return 1;
      },
    };
  });
  await p.addScriptTag({ content: b.outputFiles[0].text });
  await p.getByText("$1.23").first().waitFor();
  assert.equal(await p.getByText("Review subscription").count(), 3);
  await p.getByText("annual", { exact: true }).click();
  await p.getByText("$12.34").first().waitFor();
  await p.getByText("Review subscription").nth(1).click();
  assert.deepEqual(await p.evaluate(() => historyLog), []);
  await p.getByText("Cancel", { exact: true }).click();
  assert.deepEqual(await p.evaluate(() => historyLog), []);
  await p.getByText("Review subscription").nth(1).click();
  await p.getByText("Continue to store").click();
  await p
    .getByText(/Renews /)
    .first()
    .waitFor();
  assert.deepEqual(await p.evaluate(() => historyLog), ["standard_annual"]);
  console.log(
    "PASS simulated store, three plans, both periods, explicit confirmation and cancel",
  );
  await p.getByText("Restore purchases").click();
  await p
    .getByText(/Expires /)
    .first()
    .waitFor();
  await p.evaluate(() => window.refresh({ entitlements: { active: {} } }));
  await p.getByText("Review subscription").first().waitFor();
  console.log(
    "PASS simulated customer status, renewal, restore, expiration and entitlement refresh",
  );
} finally {
  await browser.close();
}
