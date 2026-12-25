const $ = (id) => document.getElementById(id);
const STAGES = [
  ["upload", "Copy the video into the app"],
  ["extract", "Extract frames"],
  ["upscale", "Upscale with AI"],
  ["encode", "Encode the 4K video"],
];
const STATUS = {
  upload: "Copying your video",
  queued: "Waiting for another conversion to finish",
  extract: "Extracting frames",
  upscale: "Upscaling and encoding",
  encode: "Finishing the 4K video",
};
const JOB_KEY = "upscaler-job";

let file = null; // the chosen file
let size = null; // its width and height, once known
let ready = false; // are the tools installed?
let upload = null; // the running upload request
let jobId = null;

// ---------- what is on screen ----------

function show(view) {
  for (const id of ["settings", "progress", "done"]) $(id).hidden = id !== view;
  $("replace").hidden = view !== "settings" || !file;
}

function showError(message) {
  $("error").textContent = message || "";
  $("error").hidden = !message;
}

function setText(id, text) {
  if ($(id).textContent !== text) $(id).textContent = text; // keeps screen readers quiet
}

/** Draw the source inside the 4K frame. progress 0 is its true size, 1 fills the frame. */
function drawStage(progress = 0) {
  $("source").hidden = !size;
  $("drop").hidden = Boolean(file || jobId);
  const portrait = size && size.height > size.width;
  const [targetW, targetH] = portrait ? [2160, 3840] : [3840, 2160];
  $("stage").classList.toggle("aspect-video", !portrait);
  $("stage").classList.toggle("aspect-9/16", Boolean(portrait));
  $("stage").classList.toggle("max-w-xs", Boolean(portrait));
  $("target-label").hidden = progress === 1; // it would cover the finished video
  $("target-label").textContent = `${targetW} × ${targetH}`;
  if (!size) return;
  const grow = (from) => Math.min(from, 1) + (1 - Math.min(from, 1)) * progress;
  $("source").style.setProperty("--w", grow(size.width / targetW));
  $("source").style.setProperty("--h", grow(size.height / targetH));
}

function drawBars(stages) {
  for (const [name] of STAGES) {
    const { done, total } = stages[name];
    const percent = total ? Math.floor((done / total) * 100) : 0;
    const bar = $(`bar-${name}`);
    bar.setAttribute("aria-valuenow", percent);
    bar.firstElementChild.style.width = `${percent}%`;
    $(`count-${name}`).textContent =
      name === "upload" || !total
        ? `${percent}%`
        : `${done.toLocaleString()} of ${total.toLocaleString()} frames`;
  }
}

function duration(seconds) {
  if (seconds < 60) return "less than a minute";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function bytes(count) {
  return count >= 1e9 ? `${(count / 1e9).toFixed(1)} GB` : `${Math.max(count / 1e6, 0.1).toFixed(1)} MB`;
}

function describe(job) {
  const { info } = job;
  const parts = [`${job.filename}: ${info.width} × ${info.height}, ${info.fps} frames per second`];
  if (info.variable_fps) parts.push("The frame rate varies, so it will be made constant.");
  if (!info.audio) parts.push("There is no audio track.");
  if (info.hdr) parts.push("This is an HDR video. Colours will look flatter in the result.");
  return parts.join(". ").replaceAll("..", ".");
}

// ---------- choosing a file ----------

function choose(chosen) {
  if (!chosen) return;
  URL.revokeObjectURL($("preview").src);
  file = chosen;
  size = null;
  showError();
  $("caption").textContent = `${file.name} (${bytes(file.size)})`;
  $("preview").hidden = false;
  $("preview").src = URL.createObjectURL(file);
  updateButton();
  drawStage();
  show("settings");
}

function updateButton() {
  $("convert").disabled = !(file && ready);
}

function restart() {
  file = size = jobId = null;
  localStorage.removeItem(JOB_KEY);
  $("file").value = "";
  $("preview").removeAttribute("src");
  $("preview").load();
  $("preview").controls = false;
  $("caption").textContent = "";
  showError();
  updateButton();
  drawStage();
  show("settings");
}

// ---------- converting ----------

function start() {
  const settings = new FormData($("settings"));
  const query = new URLSearchParams({
    filename: file.name,
    model: settings.get("model"),
    codec: settings.get("codec"),
  });
  const empty = { done: 0, total: 0 };
  const stages = { upload: empty, extract: empty, upscale: empty, encode: empty };
  showError();
  drawBars(stages);
  setText("status", STATUS.upload);
  setText("overall", "0");
  setText("eta", "");
  $("cancel").disabled = false;
  show("progress");

  upload = new XMLHttpRequest();
  upload.open("POST", `/api/jobs?${query}`);
  upload.setRequestHeader("Content-Type", "application/octet-stream");
  upload.responseType = "json";
  upload.upload.onprogress = (e) => drawBars({ ...stages, upload: { done: e.loaded, total: e.total } });
  upload.onload = () => {
    const { status, response } = upload;
    upload = null;
    if (status === 201) follow(response);
    else fail(typeof response?.detail === "string" ? response.detail : "The upload did not work. Try again.");
  };
  upload.onerror = () => {
    upload = null;
    fail("The app is not answering. Check that it is still running, then try again.");
  };
  upload.send(file);
}

function follow(job) {
  jobId = job.id;
  localStorage.setItem(JOB_KEY, jobId);
  $("caption").textContent = describe(job);
  size = { width: job.info.width, height: job.info.height };
  $("cancel").disabled = false;
  update(job);
}

function update(job) {
  if (job.state === "done") return finish(job);
  if (job.state === "failed") return fail(job.error);
  if (job.state === "cancelled") return fail("Conversion cancelled. The temporary files were deleted.");

  const { extract, upscale } = job.stages;
  const stage =
    job.state === "queued" ? "queued"
    : !upscale.total ? "extract"
    : upscale.done < upscale.total ? "upscale"
    : "encode";
  show("progress");
  setText("status", STATUS[stage]);
  setText("overall", String(Math.floor(job.overall * 100)));
  setText("eta", job.eta_seconds == null ? (extract.done ? "Working out the time left" : "") : `Time left: ${duration(job.eta_seconds)}`);
  drawBars({ upload: { done: 1, total: 1 }, ...job.stages });
  drawStage(job.overall);
  setTimeout(poll, 700);
}

async function poll() {
  if (!jobId) return;
  let response;
  try {
    response = await fetch(`/api/jobs/${jobId}`);
  } catch {
    setText("status", "The app is not answering. Trying again");
    setTimeout(poll, 3000);
    return;
  }
  if (response.ok) update(await response.json());
  else fail("The app was restarted, so this conversion stopped. Start it again.");
}

function finish(job) {
  const url = `/api/jobs/${job.id}/download`;
  $("download").href = url;
  $("download").download = job.output_name;
  $("done-detail").textContent =
    `${job.output_name}: ${job.info.target_width} × ${job.info.target_height}` +
    (job.output_bytes ? `, ${bytes(job.output_bytes)}` : "");
  drawStage(1);
  $("preview").hidden = false;
  $("preview").controls = true;
  $("preview").src = url;
  show("done");
}

function fail(message) {
  jobId = null;
  localStorage.removeItem(JOB_KEY);
  if (!file) restart();
  updateButton();
  drawStage();
  show("settings");
  showError(message);
}

async function cancel() {
  if (upload) {
    upload.abort();
    upload = null;
    fail("Conversion cancelled.");
    return;
  }
  $("cancel").disabled = true;
  await fetch(`/api/jobs/${jobId}`, { method: "DELETE" }).catch(() => ($("cancel").disabled = false));
}

// ---------- setup check ----------

async function checkSystem(refresh = false) {
  $("setup-again").disabled = true;
  try {
    const response = await fetch(`/api/system?refresh=${refresh}`);
    const system = await response.json();
    ready = system.ready;
    $("setup").hidden = ready;
    $("setup-list").replaceChildren(
      ...system.checks.filter((c) => !c.ok).map((c) => {
        const item = document.createElement("li");
        item.textContent = `${c.name}: ${c.detail}`;
        return item;
      }),
    );
    $("setup-command").textContent = navigator.userAgent.includes("Windows")
      ? ".venv\\Scripts\\python setup_tools.py"
      : ".venv/bin/python setup_tools.py";
    const gpu = system.checks.at(-1);
    $("system").textContent = ready
      ? gpu.warning ? `${gpu.detail}. Install your graphics driver to use your GPU.` : `Ready. Upscaling runs on ${gpu.detail}.`
      : "Conversion is off until setup is finished.";
  } catch {
    $("system").textContent = "The app is not answering. Check that it is still running, then reload this page.";
  }
  $("setup-again").disabled = false;
  updateButton();
}

// ---------- wiring ----------

$("bars").innerHTML = STAGES.map(
  ([name, label]) => `
    <div>
      <div class="flex justify-between gap-4 text-sm"><span id="label-${name}" class="font-medium">${label}</span><span id="count-${name}" class="shrink-0 tabular-nums text-soft"></span></div>
      <div id="bar-${name}" role="progressbar" aria-labelledby="label-${name}" aria-valuemin="0" aria-valuemax="100" class="mt-2 h-2 overflow-hidden rounded-full bg-line"><div class="h-full bg-gold transition-[width] duration-500 motion-reduce:transition-none"></div></div>
    </div>`,
).join("");

$("file").addEventListener("change", (e) => choose(e.target.files[0]));
$("replace").addEventListener("click", () => $("file").click());
$("settings").addEventListener("submit", (e) => (e.preventDefault(), start()));
$("cancel").addEventListener("click", cancel);
$("setup-again").addEventListener("click", () => checkSystem(true));
document.querySelector("[data-restart]").addEventListener("click", restart);

$("preview").addEventListener("loadedmetadata", (e) => {
  if (jobId || !e.target.videoWidth) return;
  size = { width: e.target.videoWidth, height: e.target.videoHeight };
  $("caption").textContent = `${file.name}: ${size.width} × ${size.height}, ${bytes(file.size)}`;
  drawStage();
});
// Some formats convert fine but cannot play in a browser. The plain frame stays.
$("preview").addEventListener("error", () => ($("preview").hidden = true));

// A file can be dropped anywhere, also to replace the current choice.
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => {
  e.preventDefault();
  if (!$("settings").hidden) choose(e.dataTransfer.files[0]);
});

addEventListener("beforeunload", (e) => {
  if (upload) e.preventDefault();
});

checkSystem();
// Pick up a conversion that was running, or finished, before the page was reloaded.
const remembered = localStorage.getItem(JOB_KEY);
if (remembered) {
  fetch(`/api/jobs/${remembered}`)
    .then((r) => (r.ok ? r.json().then(follow) : localStorage.removeItem(JOB_KEY)))
    .catch(() => {});
}
