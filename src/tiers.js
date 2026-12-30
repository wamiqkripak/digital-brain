export const tiers = Object.freeze({
  free: { gb: 5, name: "Free", brain: "Original", image: "/brain.png" },
  basic: { gb: 20, name: "Basic", brain: "Ember", image: "/basic.png" },
  standard: { gb: 50, name: "Standard", brain: "Tide", image: "/standard.png" },
  premium: { gb: 100, name: "Premium", brain: "Pulse", image: "/premium.png" },
});
export const currentTier = (info) =>
  ["premium", "standard", "basic"].find(
    (k) => info?.entitlements?.active?.[k],
  ) || "free";
export function limitBytes(tier) {
  return (tiers[tier] || tiers.free).gb * 1000000000;
}
export function checkGrowth(bytes, before, tier) {
  if (bytes > limitBytes(tier) && bytes > before)
    throw Error(
      "Plan capacity reached. Delete memories or change plans to add more.",
    );
}
export function readableSize(size) {
  if (!size) return "0 B";
  const n = Math.max(0, Math.min(3, Math.floor(Math.log10(size) / 3)));
  return +(size / 1000 ** n).toFixed(2) + " " + ["B", "KB", "MB", "GB"][n];
}
