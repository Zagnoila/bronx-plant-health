const byId = id => document.getElementById(id);
const input = byId("photo");
const drop = byId("drop");
const analyze = byId("analyze");
const statusLine = byId("status");
let currentImage = "";
let selection = 0;

for (const button of document.querySelectorAll("[data-open]")) {
  button.onclick = () => byId(button.dataset.open).showModal();
}
for (const dialog of document.querySelectorAll("dialog")) {
  dialog.onclick = event => {
    if (event.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
    }
  };
}

function reset() {
  selection++;
  currentImage = "";
  input.value = "";
  byId("preview").removeAttribute("src");
  byId("resultPhoto").removeAttribute("src");
  statusLine.textContent = "";
  byId("report").hidden = byId("confirm").hidden = true;
  byId("picker").hidden = byId("start").hidden = false;
  drop.focus({preventScroll:true});
}

function openPicker() {
  input.value = "";
  input.click();
}
drop.onclick = byId("replace").onclick = openPicker;
byId("remove").onclick = reset;
byId("again").onclick = () => {
  reset();
  window.scrollTo(0,0);
};

input.onchange = () => {
  if (input.files.length) prepare(input.files[0]);
};
drop.ondragover = e => {
  e.preventDefault();
  drop.classList.add("over");
};
drop.ondragleave = () => drop.classList.remove("over");
drop.ondrop = e => {
  e.preventDefault();
  drop.classList.remove("over");
  const files = e.dataTransfer.files;
  if (files.length === 1) prepare(files[0]);
  else statusLine.textContent = "Choose one plant photo at a time.";
};

// Only the resized photo leaves the browser, and only after a second click.
async function prepare(file) {
  reset();
  const id = selection;
  if (!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size > 12 * 1024 * 1024) {
    statusLine.textContent = "Choose a JPG, PNG or WebP up to 12 MB.";
    return;
  }
  try {
    statusLine.textContent = "Preparing your photo…";
    const photo = new Image();
    photo.src = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    await photo.decode();
    if (id !== selection) return;
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1400 / Math.max(photo.width, photo.height));
    canvas.width = Math.max(1, Math.round(photo.width * scale));
    canvas.height = Math.max(1, Math.round(photo.height * scale));
    const context = canvas.getContext("2d");
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(photo, 0, 0, canvas.width, canvas.height);
    currentImage = canvas.toDataURL("image/jpeg", .86);
    byId("preview").src = currentImage;
    statusLine.textContent = "";
    byId("picker").hidden = true;
    byId("confirm").hidden = false;
    analyze.focus({preventScroll:true});
  } catch {
    if (id === selection) statusLine.textContent = "This photo could not be opened. Try a different image.";
  }
}

const percent = n => (n * 100).toFixed(2).replace(/\.?0+$/, "") + "%";
const capitalize = name => name[0].toUpperCase() + name.slice(1);

function add(parent, tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  parent.append(el);
  return el;
}
function credit(parent, text, url) {
  if (!url?.startsWith("https://")) return;
  const link = add(parent, "a", text);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener";
}
function reference(panel, suggestion) {
  const image = suggestion?.similar_images?.[0];
  if (!image?.url?.startsWith("https://")) return;
  const figure = add(panel, "figure", "");
  const photo = add(figure, "img", "");
  photo.alt = "Reference photo of " + suggestion.name;
  photo.loading = "lazy";
  photo.onerror = () => figure.remove();
  photo.src = image.url;
  const label = add(figure, "figcaption", "Reference photo " + (image.citation || "from Kindwise") + " ");
  label.className = "fine";
  credit(label, image.license_name, image.license_url);
}

function showResults(result, image, sample) {
  const species = result.classification?.suggestions?.[0];
  const condition = result.disease?.suggestions?.[0];
  const healthy = result.is_healthy?.binary;
  const common = species?.details?.common_names?.[0];
  const name = common || species?.name || "Unidentified plant";
  byId("name").textContent = capitalize(name);
  byId("mode").textContent = sample ? "Sample result" : "Your result";
  byId("sampleCredit").hidden = !sample;
  byId("resultPhoto").src = image;
  byId("scientific").textContent = common ? species.name : "";
  byId("confidence").textContent = species ? percent(species.probability) + " species match" : "Try a closer view to identify the species.";
  byId("healthTitle").textContent = healthy === true ? "Appears healthy" : healthy === false ? "Possible signs of stress" : "Health uncertain";
  byId("healthTitle").closest("section").classList.toggle("caution", healthy !== true);
  byId("advice").textContent = healthy === true
    ? "No clear signs of stress showed up in this photo. Keep an eye on new growth and the undersides of leaves."
    : healthy === false && condition ? "Check for " + condition.name + ". Compare the signs below with your plant before taking action."
    : "Try a well-lit photo of the affected leaves for a clearer assessment.";

  byId("plantInfo").open = byId("issues").open = false;
  byId("issues").querySelector("summary").textContent = healthy === false ? "Possible issue and care" : "What else did the check consider?";
  const about = byId("about");
  const issue = byId("issue");
  about.replaceChildren();
  issue.replaceChildren();
  const description = species?.details?.description;
  add(about, "p", description?.value || (typeof description === "string" ? description : "No further details were available for this plant."));
  credit(about, "Description source " + (description?.license_name || ""), description?.citation);
  reference(about, species);
  if (condition) {
    add(issue, "p", capitalize(condition.name) + " · " + percent(condition.probability) + " match").style.fontWeight = 800;
    if (healthy) add(issue, "p", "This is a comparison only. The overall check found no clear signs of an issue. A match alone does not mean treatment is needed.");
    const details = condition.details || {};
    if (details.description) add(issue, "p", details.description.value || details.description);
    reference(issue, condition);
    if (healthy === false) {
      const groups = Object.entries(details.treatment || {}).filter(([, list]) => Array.isArray(list) && list.length);
      if (!groups.length) add(issue, "p", "No care steps were returned. Ask a local grower to take a look.");
      for (const [type, steps] of groups) {
        add(issue, "strong", capitalize(type));
        const list = add(issue, "ul", "");
        for (const step of steps) add(list, "li", step);
      }
    }
  } else add(issue, "p", "No specific condition was suggested.");

  byId("start").hidden = true;
  byId("report").hidden = false;
  byId("name").focus({preventScroll:true});
  window.scrollTo(0,0);
}

analyze.onclick = async () => {
  if (!currentImage || analyze.disabled) return;
  const controls = byId("confirm").querySelectorAll("button");
  controls.forEach(button => button.disabled = true);
  analyze.setAttribute("aria-busy", "true");
  analyze.querySelector("span").textContent = "Checking your plant…";
  statusLine.textContent = "";
  try {
    const response = await fetch("/api/identify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({image:currentImage.split(",")[1]})
    });
    if (!response.ok) throw new Error("Service unavailable");
    const result = await response.json();
    if (!result.is_plant?.binary) {
      statusLine.textContent = "No plant detected. Try a closer photo of a leaf or stem.";
      return;
    }
    showResults(result, currentImage, false);
  } catch {
    statusLine.textContent = "The live check is unavailable. Try again later, or remove this photo to view the sample.";
  } finally {
    controls.forEach(button => button.disabled = false);
    analyze.removeAttribute("aria-busy");
    analyze.querySelector("span").textContent = "Check plant health";
  }
};

byId("sample").onclick = async () => {
  const id = ++selection;
  statusLine.textContent = "Opening the basil example…";
  try {
    const response = await fetch("basil.json");
    if (!response.ok) throw new Error("Sample unavailable");
    const data = await response.json();
    if (id === selection) showResults(data, "basil.jpg", true);
  } catch {
    if (id === selection) statusLine.textContent = "The sample could not load. Check your connection and try again.";
  }
};
