const portal = "http://127.0.0.1:4183";
export const webGoogle =
  typeof location !== "undefined" &&
  location.origin === "http://127.0.0.1:4182";
let connecting = false;
export function authorizeWeb(service, signal) {
  if (!webGoogle || connecting || signal.aborted)
    throw Error("Start one Google connection at a time in the local preview.");
  const popup = window.open(
    portal + "/connect",
    "_blank",
    "popup,width=500,height=650",
  );
  if (!popup) throw Error("Allow pop-ups for this app, then try again.");
  connecting = true;
  const challenge = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    let ready = false;
    function finish(result) {
      if (result) window.focus();
      connecting = false;
      clearInterval(watch);
      clearTimeout(timeout);
      signal.removeEventListener("abort", cancel);
      window.removeEventListener("message", message);
      if (!popup.closed) popup.close();
      if (result) resolve(result);
      else
        reject(
          Error(
            ready
              ? "Google sign-in stopped. Try again."
              : "Google helper unavailable. Run Open Digital Brain.cmd and allow pop-ups.",
          ),
        );
    }
    function cancel() {
      finish();
    }
    function message(event) {
      if (
        signal.aborted ||
        event.source !== popup ||
        event.origin !== portal ||
        !event.data
      )
        return;
      const data = event.data;
      if (data.kind === "brain-ready") {
        ready = true;
        popup.postMessage(
          { kind: "brain-request", service, challenge },
          portal,
        );
      } else if (
        ready &&
        data.kind === "brain-result" &&
        data.challenge === challenge &&
        typeof data.token === "string" &&
        data.expires > 0
      ) {
        finish(data);
      }
    }
    const watch = setInterval(() => {
      if (popup.closed) cancel();
    }, 500);
    const timeout = setTimeout(cancel, 600000);
    window.addEventListener("message", message);
    signal.addEventListener("abort", cancel, { once: true });
  });
}
