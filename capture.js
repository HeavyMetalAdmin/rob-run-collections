// Screen capture through the browser's own screen-share picker.
// Passive only: it copies one frame of the window you share when you press Capture.
// It never touches the game process, its memory or your keyboard and mouse.
(function () {
  let stream = null, video = null;
  const supported = () => !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);

  async function start() {
    if (!supported()) throw new Error("This browser can't share a window. Use Chrome or Edge.");
    stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5 }, audio: false });
    video = document.createElement("video");
    video.muted = true; video.playsInline = true; video.srcObject = stream;
    await video.play();
    stream.getVideoTracks()[0].addEventListener("ended", stop);
    update();
  }
  function stop() {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null; video = null; update();
  }
  const active = () => !!(stream && stream.active);

  // One frame of the shared window as a canvas.
  async function grab() {
    if (!active()) await start();
    if (!video.videoWidth) await new Promise((r) => video.addEventListener("loadedmetadata", r, { once: true }));
    await new Promise((r) => requestAnimationFrame(() => r()));
    const c = document.createElement("canvas");
    c.width = video.videoWidth; c.height = video.videoHeight;
    c.getContext("2d", { willReadFrequently: true }).drawImage(video, 0, 0);
    return c;
  }

  function update() {
    document.querySelectorAll("[data-capstate]").forEach((el) => (el.textContent = active() ? "Sharing the game window" : "Not sharing yet: the first Capture asks which window"));
    document.querySelectorAll(".capstop").forEach((b) => (b.hidden = !active()));
  }

  window.RR_CAPTURE = { start, stop, grab, active, supported, update };
})();
