import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { once } from "node:events";
const url = "http://127.0.0.1:4182";
const ready = async () => {
  try {
    const r = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(1600),
    });
    return r.ok && (await r.text()).includes("<title>Digital Brain</title>");
  } catch {
    return false;
  }
};
let child;
if (!(await ready())) {
  child = spawn(process.execPath, ["serve.mjs"], {
    stdio: "inherit",
    windowsHide: true,
  });
  await new Promise((r) => setTimeout(r, 1200));
  if (!(await ready())) {
    child.kill();
    throw Error(
      "Local preview did not start. Check that port 4182 is available.",
    );
  }
}
if (!child) {
  try{
    const response=await fetch("http://127.0.0.1:4183/connect",{redirect:"error",signal:AbortSignal.timeout(2500)})
    if(!response.ok) throw Error("No helper")
  }catch{
    child=spawn(process.execPath,["google-bridge.mjs"],{stdio:"inherit",windowsHide:true})
  }
}
await import("./offline-google.mjs");
const brave = [process.env.ProgramFiles, process.env.LOCALAPPDATA]
  .map((p) => p + "\\BraveSoftware\\Brave-Browser\\Application\\brave.exe")
  .find(existsSync);
console.log(url);
if (brave) spawn(brave, [url], { stdio: "ignore", detached: true }).unref();
else if (process.platform === "win32") spawn("cmd", ["/c", "start", "", url], { stdio: "ignore" });
if (child) await once(child, "exit");
