// Same mobile viewport, blocked services, CPU and network for the two measurements.
// Both servers must replay the same read-only inventory on the loopback interface.
module.exports = async function openMobilePage(browser, net) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
    serviceWorkers: "block",
    ignoreHTTPSErrors: false,
  });
  const p = await ctx.newPage(),
    cdp = await ctx.newCDPSession(p);
  await cdp.send("Network.enable");
  await cdp.send("Network.setBlockedURLs", {
    urls: [
      "*googletag*",
      "*google-analytics*",
      "*facebook*",
      "*audience*",
      "*analytics*",
      "*performance*",
      "*leads*",
      "*insights*",
      "*googleapis*",
      "*gstatic*",
    ],
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: net === "3G" ? 6 : 4 });
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: net === "3G" ? 300 : 85,
    downloadThroughput: (net === "3G" ? 1.6 : 9) * 125000,
    uploadThroughput: (net === "3G" ? 0.75 : 1.5) * 125000,
  });
  return { ctx, p };
};
