const IMAGE_SIZE = 1440;
const offlinePreview = true;

function asset(name) {
  return `./${name.split("/").pop()}`;
}

// Tags describe visible motifs, keeping the selection grounded in the supplied artwork.
const motifs = {
  water: /下雨|雨|海|湖|江|溪|浪|水|潮|船|河|泪|water|rain|ocean|sea|wave|lake/giu,
  field: /草|树|林|田|花|山|叶|风|公园|春|tree|flower|hill|grass|wind/giu,
  glow: /阳光|太阳|光|温暖|夕阳|午后|早晨|清晨|微亮|金色|sun|warm|light|morning/giu,
  dusk: /晚霞|黄昏|傍晚|日落|粉色|暮|落日|天边|dusk|sunset|pink/giu,
  night: /夜|星|月|黑|蓝|凌晨|灯|梦|night|star|moon|blue|dream/giu,
  distance: /从前|那年|小时候|回忆|以前|远|久|沉默|静|雾|离开|安静|过往|remember|silent|mist|fog|ago/giu,
  home: /家|回去|回家|屋|窗|院|路|门|厨房|家乡|家门|home|window|door|road/giu,
};

const photographs = [
  [1, "field", "distance"], [2, "night"], [3, "glow", "field"], [5, "water", "field"],
  [6, "distance", "water"], [8, "night", "glow"], [9, "water", "field", "glow"],
  [10, "night", "dusk"], [11, "night", "distance"], [12, "field", "glow", "distance"],
  [13, "water", "night"], [14, "field", "glow", "home"], [16, "dusk", "glow"],
  [17, "field", "glow", "distance"], [18, "dusk", "field", "distance"], [21, "glow", "field", "home"],
  [24, "field", "glow"], [26, "field", "dusk"], [28, "water", "distance"],
  [29, "home", "night", "glow"], [30, "water", "distance"], [31, "water", "glow"],
  [32, "night"], [33, "water", "distance", "dusk"], [40, "water", "night"],
  [42, "field", "distance"], [43, "field", "distance"],
  [4, "glow", "night"], [7, "night", "distance"], [15, "dusk", "night"], [19, "glow", "distance"],
  [20, "field", "glow"], [22, "water", "distance"], [23, "glow", "water"], [25, "water", "night"],
  [27, "field", "glow"], [34, "water", "distance"], [35, "water", "glow"], [36, "night", "field"],
  [37, "glow", "distance"], [38, "dusk", "glow"], [39, "glow", "field"], [41, "field", "distance"],
];

const openingPhotographs = [18, 3, 30, 26, 13, 14, 32, 21, 17, 1];

function photographSource(id) {
  return asset(`memories/memory-${String(id).padStart(2, "0")}.jpg`);
}

function hasPhotograph(id) {
  return photographs.some(([key]) => key === id);
}

function selectPhotograph(message, randomness = Math.random) {
  const matches = Object.fromEntries(Object.entries(motifs).map(([tag, expression]) =>
    [tag, Math.min(4, [...message.matchAll(expression)].length)]));
  const candidates = photographs.map(([id, ...tags]) => ({
    id,
    score: tags.reduce((sum, tag) => sum + matches[tag], 0),
  }));
  const best = Math.max(...candidates.map(({ score }) => score));
  const related = candidates.filter(({ score }) => best ? score > 0 && score >= best - 1 : true);
  const weighted = related.flatMap(({ id, score }) =>
    Array(1 + score * score).fill(id));
  return weighted[Math.floor(randomness() * weighted.length)];
}

async function renderArtwork(id) {
  if (!hasPhotograph(id)) throw new Error("Unknown photograph.");
  const photo = new Image();
  photo.src = photographSource(id);
  await photo.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = IMAGE_SIZE;
  const context = canvas.getContext("2d");
  context.imageSmoothingQuality = "high";
  const size = Math.min(photo.naturalWidth, photo.naturalHeight);
  const x = (photo.naturalWidth - size) / 2;
  const y = (photo.naturalHeight - size) / 2;
  context.drawImage(photo, x, y, size, size, 0, 0, IMAGE_SIZE, IMAGE_SIZE);
  return canvas;
}


const artworkAssets = [
  "card-front-footer.png",
  "card-back-header.png",
  "card-back-footer.png",
];

let loadedAssets;
function loadAssets() {
  loadedAssets ??= Promise.all(artworkAssets.map(async (source) => {
    const image = new Image();
    image.src = asset(source);
    await image.decode();
    return image;
  })).catch((error) => {
    loadedAssets = undefined;
    throw error;
  });
  return loadedAssets;
}

const typeface = '"FZLanTingHeiS-DB-GB", "方正兰亭中黑简体", "PingFang SC", "Microsoft YaHei", sans-serif';
const segmenter = new Intl.Segmenter("zh-CN", { granularity: "grapheme" });
const closingPunctuation = /^[，。！？；：、）］】》」』”’…,.!?;:)]/u;

function workNumber(id) {
  return "No. " + id.replaceAll("-", "").slice(0, 12).toUpperCase();
}

function wrap(context, text, width) {
  return text.split(/\r?\n/).flatMap((paragraph) => {
    const lines = [];
    let line = "";
    for (const { segment } of segmenter.segment(paragraph)) {
      if (line && !closingPunctuation.test(segment) && context.measureText(line + segment).width > width) {
        lines.push(line.trimEnd());
        line = segment.trimStart();
      } else {
        line += segment;
      }
    }
    lines.push(line);
    return lines;
  });
}

function fitCopy(context, text, width, height, preferredSize) {
  const paragraphs = text.replace(/\n\s*\n(?:\s*\n)*/g, "\n\n");
  for (const copy of [paragraphs, text.replace(/\s+/g, " ")]) {
    for (let size = preferredSize; size >= 15; size--) {
      context.font = `400 ${size}px ${typeface}`;
      const lines = wrap(context, copy, width);
      const leading = size * 1.47;
      if (lines.length * leading <= height) return { lines, leading };
    }
  }
  throw new Error("Postcard text exceeds available space.");
}

function paintCopy(context, text, x, y, width, height, size) {
  const { lines, leading } = fitCopy(context, text, width, height, size);
  lines.forEach((line, index) => context.fillText(line, x, y + index * leading));
}

async function paintPostcard(canvas, artwork, record, side, scale = 1) {
  const [frontFooter, backHeader, backFooter] = await loadAssets();
  canvas.width = 1074 * scale;
  canvas.height = 1516 * scale;
  const context = canvas.getContext("2d");
  context.scale(scale, scale);
  context.fillStyle = "#fff";
  context.fillRect(0, 0, 1074, 1516);
  context.imageSmoothingQuality = "high";

  if (side === "front") {
    context.drawImage(artwork, 151, 130, 772, 772);
    context.drawImage(frontFooter, 0, 1036);
    return;
  }

  context.drawImage(backHeader, 380, 0);
  context.drawImage(backFooter, 0, 1223);
  context.drawImage(artwork, 563, 805, 417, 417);
  context.fillStyle = "#22201e";
  context.textBaseline = "top";
  context.font = `400 29px ${typeface}`;
  context.fillText(workNumber(record.id), 65, 49, 305);
  context.font = `400 23px ${typeface}`;
  context.fillText(new Intl.DateTimeFormat("zh-CN").format(new Date(record.createdAt)), 65, 95);

  if (record.showRecipient !== false && record.recipient) {
    paintCopy(context, `致：　${record.recipient}`, 65, 378, 900, 124, 37);
  }
  if (record.showMessage !== false) {
    paintCopy(context, record.message, 65, 560, 905, 226, 38);
  }
}

function encodePng(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((file) => file ? resolve(file) : reject(new Error("PNG encoding failed.")), "image/png");
  });
}

function downloadFile(file, name) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 45_000);
}


const gallerySelections = [18, 6, 14, 30, 26, 32].map((id) => ({
  id: `selection-${id}`,
  imageUrl: photographSource(id),
}));

const previewWorks = new Map();

function galleryContains(id) {
  return previewWorks.has(id);
}

async function publishGalleryImage(id, image, signal) {
  if (offlinePreview) {
    if (!previewWorks.has(id)) {
      const imageUrl = URL.createObjectURL(image);
      previewWorks.set(id, { id, artworkNumber: workNumber(id), imageUrl });
    }
    return;
  }
  const response = await fetch(`/api/gallery/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "image/png" },
    body: image,
    signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
  });
  if (!response.ok) throw new Error("Gallery upload failed.");
}

async function readGallery(signal) {
  if (offlinePreview) return [...previewWorks.values()];
  const response = await fetch("/api/gallery", { signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]) });
  if (!response.ok) throw new Error("Gallery unavailable.");
  return (await response.json()).artworks;
}


const closingCopy = [
  ["如果今天，你想起了一个人，", "如果还有机会，就告诉TA吧。"],
  ["如果已经无法再见，那就允许自己，", "在今天，再一次想念TA。"],
];

const questions = [
  "如果思念有颜色，它会是什么颜色？",
  "如果思念可以被看见，它会是什么样子？",
];

const INTRO_MS = 3400;
const PHOTO_INTERVAL_MS = 265;
const CARD_MS = 2980;
const ENVELOPE_EXIT_MS = 390;
const printPositions = [
  [0, 0], [14, -13], [-20, -7], [22, 14], [-22, 18],
  [13, 21], [22, -22], [-24, 6], [-10, -17], [1, 3],
];
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function pauseFor(duration, signal) {
  if (signal.aborted || duration <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    const complete = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", complete);
      resolve();
    };
    const timer = setTimeout(complete, duration);
    signal.addEventListener("abort", complete, { once: true });
  });
}

const threadPaths = {
  top: "M325 -88C330.5 -20.8333 362.1 108.6 444.5 89C547.5 64.5 444.5 -10 444.5 39.5C444.5 89 654 192 888.5 159",
  bottom: "M-71 1303.92C-25.2349 1253.4 89.7179 1210.99 131.882 1269.55C184.586 1342.74 28.7135 1347.7 59.7623 1308.35C90.8111 1269.01 349.406 1156.88 643.5 1463.86",
  writing: "M0 1411.38C24.5623 1347.79 116.609 1266.92 176.991 1306.42C252.469 1355.8 108.783 1416.42 123.626 1368.55C138.468 1320.67 339.527 1123.14 724.261 1303.99",
};

function thread(edge) {
  return `<svg class="red-thread" viewBox="0 0 649 1412" aria-hidden="true" focusable="false"><path d="${threadPaths[edge]}" stroke-width="${edge === "top" ? 3 : 5}"/></svg>`;
}

function exhibitionMark(page) {
  return `<img class="exhibition-mark" src="${asset(`${page}-mark.svg`)}" alt="长长 常常的思念 · Longing, Again and Again">`;
}

function showOpening(root, signal, next) {
  root.innerHTML = `
    <section class="portrait opening playing">
      <video class="opening-film" muted playsinline autoplay preload="auto" aria-hidden="true"></video>
      ${thread("top")}
      <div class="opening-body">
        <div class="opening-copy">
          <h1>思念的显影</h1>
          <p class="english-display" lang="en">The Color of Longing</p>
        </div>
        <figure class="opening-stack" aria-hidden="true"></figure>
        <div class="opening-controls">
          <button type="button" class="text-link" data-skip>跳过开场</button>
        </div>
      </div>
      ${thread("bottom")}
    </section>`;

  const stage = root.querySelector(".opening");
  const stack = stage.querySelector(".opening-stack");
  const placePrint = (image, index) => {
    const print = document.createElement("div");
    const [x, y] = printPositions[index];
    print.className = "opening-print";
    print.style.setProperty("--print-x", x);
    print.style.setProperty("--print-y", y);
    print.append(image);
    if (index === 0) stack.prepend(print);
    else stack.append(print);
  };
  const film = stage.querySelector(".opening-film");
  const still = reducedMotion();
  film.poster = asset("tree-poster.jpg");
  let blobUrl;
  let filmReady = Promise.resolve();
  if (!still) {
    const filmSource = asset("tree-opening.mp4");
    if (filmSource.startsWith("data:")) {
      const bytes = atob(filmSource.slice(filmSource.indexOf(",") + 1));
      const encoded = new Uint8Array(bytes.length);
      for (let index = 0; index < bytes.length; index++) encoded[index] = bytes.charCodeAt(index);
      blobUrl = URL.createObjectURL(new Blob([encoded], { type: "video/mp4" }));
    }
    film.muted = true;
    filmReady = new Promise((resolve) => {
      film.addEventListener("playing", resolve, { once: true, signal });
      film.addEventListener("error", resolve, { once: true, signal });
      film.src = blobUrl ?? filmSource;
      void film.play().catch(resolve);
    });
  }
  signal.addEventListener("abort", () => {
    film.pause();
    if (blobUrl) URL.revokeObjectURL(blobUrl);
  }, { once: true });
  const available = new Map();
  const preload = (still ? openingPhotographs.slice(0, 1) : openingPhotographs)
    .map(async (id, index) => {
      const image = new Image();
      image.alt = "";
      image.src = photographSource(id);
      try {
        await image.decode();
        if (signal.aborted) return;
        if (index === 0) placePrint(image, index);
        else available.set(index, image);
      } catch { /* Other available photographs still play. */ }
    });
  const skip = stage.querySelector("[data-skip]");
  const play = async () => {
    await Promise.all([
      Promise.race([filmReady, pauseFor(4000, signal)]),
      Promise.race([Promise.allSettled(preload), pauseFor(450, signal)]),
    ]);
    if (signal.aborted) return;
    const start = performance.now();
    if (!still) {
      for (let index = 1; index < openingPhotographs.length; index++) {
        await pauseFor(PHOTO_INTERVAL_MS * index - (performance.now() - start), signal);
        if (signal.aborted) return;
        const image = available.get(index);
        if (image) placePrint(image, index);
      }
    }
    const exitTime = reducedMotion() ? 0 : 300;
    await pauseFor(INTRO_MS - exitTime - (performance.now() - start), signal);
    if (signal.aborted) return;
    stage.classList.add("opening-exit");
    await pauseFor(exitTime, signal);
    if (!signal.aborted) next();
  };
  void play();
  skip.addEventListener("click", next);
}

function showPreface(root, signal) {
  root.innerHTML = `
    <section class="portrait preface">
      ${thread("top")}
      <div class="preface-body">
        <p class="preface-dedication">
          <span>我对你，是长长的、常常的思念。</span>
          <span lang="en">I long for you, through the years, again and again.</span>
        </p>
        <div class="preface-note">
          <h1>${exhibitionMark("preface")}</h1>
          <div class="preface-questions" hidden>
            <p>${questions[0]}</p><p>${questions[1]}</p>
          </div>
        </div>
        <a class="button primary preface-action" href="/create" hidden>写下我的思念</a>
      </div>
      ${thread("bottom")}
    </section>`;
  const stage = root.querySelector(".preface");
  void pauseFor(reducedMotion() ? 0 : 1100, signal).then(() => {
    if (signal.aborted) return;
    stage.querySelector(".preface-questions").hidden = false;
    stage.querySelector(".preface-action").hidden = false;
  });
}

function setWritingPrompt(element, text, signal) {
  if (reducedMotion()) {
    element.textContent = text;
    return;
  }
  const letters = [...text];
  let cursor = 0;
  element.classList.add("typing");
  void (async () => {
    while (!signal.aborted && cursor < letters.length) {
      element.textContent += letters[cursor++];
      await pauseFor(74, signal);
    }
    element.classList.remove("typing");
  })();
}

function envelopeScene() {
  const pocket = "M1 1 C26 4 39 15 56 32 L113 82 H207 L264 32 C281 15 294 4 319 1 V155 H1 Z";
  return `
    <div class="envelope-scene">
      <svg class="envelope-back envelope-piece" viewBox="0 0 320 156" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="envelope-lining" x2=".12" y2="1">
            <stop stop-color="#779bb1"/><stop offset="1" stop-color="#a0bcca"/>
          </linearGradient>
        </defs>
        <rect x="1" y="1" width="318" height="154" rx="3" fill="url(#envelope-lining)"/>
      </svg>
      <svg class="envelope-flap envelope-piece" viewBox="0 0 320 145" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="envelope-flap-paper" x2=".3" y2="1">
            <stop stop-color="#a8c6d8"/><stop offset="1" stop-color="#85a9bf"/>
          </linearGradient>
        </defs>
        <path d="M1 144 C3 121 15 100 31 84 L137 12 Q160 -6 183 12 L289 84 C305 100 317 121 319 144Z"
          fill="url(#envelope-flap-paper)" stroke="#c0d8e4" stroke-width="1.15"/>
        <path d="M1 144 H319" stroke="#e7f1f7" stroke-opacity=".9"/>
      </svg>
      <div class="envelope-card-window" aria-hidden="true"><canvas class="envelope-card"></canvas></div>
      <svg class="envelope-pocket envelope-piece" viewBox="0 0 320 156" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="envelope-pocket-paper" x2=".12" y2="1">
            <stop stop-color="#b3cfdb"/><stop offset=".54" stop-color="#95bacd"/><stop offset="1" stop-color="#82a9bf"/>
          </linearGradient>
          <linearGradient id="envelope-bottom-fold" x2=".2" y2="1">
            <stop stop-color="#afcddc"/><stop offset="1" stop-color="#90b5c9"/>
          </linearGradient>
          <pattern id="envelope-grain" width="80" height="80" patternUnits="userSpaceOnUse">
            <image href="${asset("vellum-grain.png")}" width="80" height="80"/>
          </pattern>
        </defs>
        <path d="${pocket}" fill="url(#envelope-pocket-paper)" stroke="#96b9cd" stroke-width="1"/>
        <path d="M1 155 C5 142 16 132 29 121 L106 88 Q113 82 123 82 H197 Q207 82 214 88 L291 121 C304 132 315 142 319 155Z"
          fill="url(#envelope-bottom-fold)"/>
        <path d="M1 155 C5 142 16 132 29 121 L106 88 Q113 82 123 82 H197 Q207 82 214 88 L291 121 C304 132 315 142 319 155"
          fill="none" stroke="#e3eff5" stroke-opacity=".76" stroke-width="1"/>
        <path d="M1 1 C26 4 39 15 56 32 L113 82 H207 L264 32 C281 15 294 4 319 1"
          fill="none" stroke="#dfedf4" stroke-opacity=".68" stroke-width="1"/>
        <path d="${pocket}" fill="url(#envelope-grain)" opacity=".9"/>
      </svg>
    </div>`;
}

async function openEnvelope(stage, signal) {
  await pauseFor(reducedMotion() ? 0 : 680, signal);
  if (signal.aborted) return;
  stage.classList.add("is-opening");
  if (reducedMotion()) return;
  await pauseFor(CARD_MS - ENVELOPE_EXIT_MS, signal);
  if (signal.aborted) return;
  stage.classList.add("is-completing");
  await pauseFor(ENVELOPE_EXIT_MS, signal);
}

function landPostcard(preview, face, source) {
  source.canvas.classList.remove("envelope-card");
  face.replaceChildren(source.canvas);
  if (reducedMotion() || !preview.animate) return;
  const target = preview.getBoundingClientRect();
  if (!source.box.width || !target.width) return;
  const dx = source.box.left - target.left;
  const dy = source.box.top - target.top;
  const scale = source.box.width / target.width;
  preview.animate([
    { transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
    { transform: "none" },
  ], { duration: 550, easing: "cubic-bezier(.25,.74,.24,1)" });
}

function enablePostcardTurn(turn, signal, describe) {
  let rotation = 0;
  let activePointer;
  let dragged = false;
  let manual = false;
  let ready = false;

  const orient = (offset = 0) => turn.style.setProperty("--turn-angle", `${rotation + offset}deg`);
  const flip = (direction) => {
    rotation += direction * 180;
    orient();
    describe(rotation % 360 === 0 ? "front" : "back");
  };
  const use = (direction) => {
    if (!ready) return;
    manual = true;
    flip(direction);
  };
  turn.addEventListener("pointerdown", (event) => {
    if (!ready || !event.isPrimary || event.button !== 0) return;
    activePointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    dragged = false;
  }, { signal });
  turn.addEventListener("pointermove", (event) => {
    if (activePointer?.id !== event.pointerId) return;
    const dx = event.clientX - activePointer.x;
    const dy = event.clientY - activePointer.y;
    if (!dragged && (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy))) return;
    if (!dragged) turn.setPointerCapture(event.pointerId);
    dragged = manual = true;
    turn.classList.add("dragging");
    orient(Math.min(48, Math.max(-48, dx * .64)));
  }, { signal });
  const release = (event) => {
    if (activePointer?.id !== event.pointerId) return;
    const dx = event.clientX - activePointer.x;
    activePointer = undefined;
    turn.classList.remove("dragging");
    if (event.type === "pointerup" && dragged && Math.abs(dx) > 30) flip(Math.sign(dx));
    else orient();
  };
  turn.addEventListener("pointerup", release, { signal });
  turn.addEventListener("pointercancel", release, { signal });
  turn.addEventListener("click", (event) => {
    if (!dragged || !event.detail) use(-1);
    dragged = false;
  }, { signal });
  turn.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    use(event.key === "ArrowLeft" ? -1 : 1);
  }, { signal });

  return () => {
    ready = true;
    turn.disabled = false;
    void pauseFor(reducedMotion() ? 650 : 1080, signal).then(() => {
      if (!signal.aborted && !manual) flip(-1);
    });
  };
}


function createGalleryReel(wall, signal, openPhoto) {
  const deck = wall.querySelector(".floating-deck");
  const cards = new Map();
  let photos = [];
  let position = 0;
  let target = 0;
  let frame = 0;
  let wheelTimer;
  let pointer;
  let dragged = false;

  const wrap = (index) => ((index % photos.length) + photos.length) % photos.length;
  const makeCard = (photo) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "floating-print";
    card.classList.toggle("recent-print", Boolean(photo.recent));
    const print = document.createElement("span");
    print.className = "floating-photo";
    const image = new Image(420, 420);
    image.alt = "";
    image.draggable = false;
    image.decoding = "async";
    image.src = photo.imageUrl;
    const caption = document.createElement("span");
    caption.className = "floating-label";
    caption.textContent = photo.artworkNumber;
    print.append(image, caption);
    card.append(print);
    card.addEventListener("click", (event) => {
      if (dragged && event.detail) return;
      const destination = Number(card.dataset.position);
      if (card.dataset.centered === "true" && Math.abs(target - position) < .05) openPhoto(photo, card);
      else moveTo(destination);
    });
    deck.append(card);
    return card;
  };

  const draw = () => {
    if (!photos.length) return;
    const center = Math.round(position);
    const seen = new Set();
    for (const step of [0, -1, 1, -2, 2, -3, 3]) {
      const index = wrap(center + step);
      const photo = photos[index];
      if (seen.has(photo.id)) continue;
      seen.add(photo.id);
      const card = cards.get(photo.id) ?? makeCard(photo);
      cards.set(photo.id, card);
      const offset = center + step - position;
      const distance = Math.abs(offset);
      const depth = Math.min(310, distance * 126);
      const y = Math.sign(offset) * (1 - Math.exp(-distance * .58)) * wall.clientHeight * .59;
      const x = Math.sin(offset * 1.43) * wall.clientWidth * .19 * Math.min(1, distance * 1.7);
      const angle = Math.max(-68, Math.min(68, offset * -36));
      card.dataset.position = center + step;
      card.dataset.centered = String(step === 0);
      card.tabIndex = step === 0 ? 0 : -1;
      card.setAttribute("aria-label", `${step === 0 ? "查看" : "聚焦"} ${photo.artworkNumber}`);
      card.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px) perspective(660px) translateZ(${-depth}px) rotateX(${angle}deg) rotateZ(${Math.sin(offset) * 6}deg)`;
      card.style.opacity = String(Math.max(0, 1 - distance * .21));
      card.style.zIndex = String(20 - Math.floor(distance * 4));
      card.style.pointerEvents = distance > 2.45 ? "none" : "";
    }
    for (const [id, card] of cards) {
      if (seen.has(id)) continue;
      card.remove();
      cards.delete(id);
    }
  };

  const animate = () => {
    frame = 0;
    if (signal.aborted) return;
    const delta = target - position;
    if (Math.abs(delta) < .002) position = target;
    else position += delta * .16;
    draw();
    if (Math.abs(target - position) >= .002) frame = requestAnimationFrame(animate);
  };
  const moveTo = (next) => {
    target = next;
    if (reducedMotion()) {
      position = Math.round(target);
      draw();
    } else if (!frame) {
      frame = requestAnimationFrame(animate);
    }
  };

  wall.addEventListener("keydown", (event) => {
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    moveTo(Math.round(target) + (["ArrowDown", "ArrowRight"].includes(event.key) ? 1 : -1));
  }, { signal });
  wall.addEventListener("wheel", (event) => {
    if (event.ctrlKey || photos.length < 2) return;
    event.preventDefault();
    const amount = (event.deltaY || event.deltaX) * (event.deltaMode === 1 ? 19 : 1);
    if (reducedMotion()) {
      if (!wheelTimer) moveTo(Math.round(target) + Math.sign(amount));
    } else {
      moveTo(target + Math.max(-.65, Math.min(.65, amount / 164)));
    }
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => {
      wheelTimer = undefined;
      moveTo(Math.round(target));
    }, 140);
  }, { passive: false, signal });

  wall.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    clearTimeout(wheelTimer);
    wheelTimer = undefined;
    dragged = false;
    pointer = { id: event.pointerId, start: event.clientY, last: event.clientY, time: event.timeStamp, base: position, velocity: 0 };
  }, { signal });
  wall.addEventListener("pointermove", (event) => {
    if (pointer?.id !== event.pointerId || photos.length < 2) return;
    const change = pointer.start - event.clientY;
    if (!dragged && Math.abs(change) < 7) return;
    if (!dragged) {
      dragged = true;
      wall.setPointerCapture(event.pointerId);
    }
    pointer.velocity = (pointer.last - event.clientY) / Math.max(1, event.timeStamp - pointer.time);
    pointer.last = event.clientY;
    pointer.time = event.timeStamp;
    if (!reducedMotion()) moveTo(pointer.base + change / 158);
  }, { signal });
  const release = (event) => {
    if (pointer?.id !== event.pointerId) return;
    if (dragged) {
      const change = pointer.start - event.clientY;
      const glide = event.timeStamp - pointer.time < 100 ? pointer.velocity * .27 : 0;
      const offset = change / 158 + Math.max(-.65, Math.min(.65, glide));
      const step = Math.round(offset) || (Math.abs(change) > 28 ? Math.sign(change) : 0);
      moveTo(Math.round(pointer.base) + step);
    }
    pointer = undefined;
  };
  wall.addEventListener("pointerup", release, { signal });
  wall.addEventListener("pointercancel", release, { signal });
  wall.addEventListener("lostpointercapture", release, { signal });
  window.addEventListener("resize", draw, { signal });
  signal.addEventListener("abort", () => {
    clearTimeout(wheelTimer);
    cancelAnimationFrame(frame);
  }, { once: true });

  return {
    show(next, featuredId) {
      const selected = photos.length ? photos[wrap(Math.round(position))]?.id : undefined;
      photos = next;
      const index = photos.findIndex((photo) => photo.id === (featuredId ?? selected));
      target = position = Math.max(0, index);
      draw();
    },
  };
}


const main = document.querySelector("main");
const storageKey = offlinePreview ? "longing-exhibition-preview-v2" : "longing-my-session-v1";
const emptyDraft = () => ({ recipient: "", message: "" });
const readSession = () => {
  try { return JSON.parse(sessionStorage.getItem(storageKey)) ?? {}; }
  catch { return {}; }
};

const saved = readSession();
let draft = { recipient: saved.draft?.recipient ?? "", message: saved.draft?.message ?? "" };
let record = hasPhotograph(saved.record?.artworkKey) ? saved.record : null;
let currentCanvas;
let routeController;

function remember() {
  try { sessionStorage.setItem(storageKey, JSON.stringify({ draft, record })); }
  catch { /* The current page still works with in-memory state. */ }
}

function makeId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(........)(....)(....)(....)(............)$/, "$1-$2-$3-$4-$5");
}

function browserPath() {
  const path = offlinePreview ? location.hash.slice(1) : location.pathname;
  return path.replace(/\/$/, "") || "/";
}

function currentPath() {
  return history.state?.showPreface ? "/preface" : browserPath();
}

function navigate(path, replace = false, arrival) {
  const showPreface = path === "/preface";
  const address = showPreface ? "/" : path;
  history[replace ? "replaceState" : "pushState"]({ showPreface }, "", offlinePreview ? "#" + address : address);
  showPage({ arrival });
}

function setTitle(title) {
  document.title = title ? `${title} · 思念的显影` : "思念的显影 · The Color of Longing";
}

function create(signal) {
  setTitle("记录思念");
  main.innerHTML = `
    <section class="portrait writing">
      ${thread("writing")}
      <div class="writing-top">${exhibitionMark("writing")}</div>
      <form id="memory" novalidate>
        <div class="letter-sheet">
          <h1><span class="sr-only">写下一份思念</span><span data-typewriter aria-hidden="true"></span></h1>
          <div class="field field-recipient">
            <label for="recipient">你在思念谁？<span class="sr-only">（选填）</span></label>
            <textarea id="recipient" rows="2" maxlength="40" autocomplete="off"></textarea>
          </div>
          <div class="field field-message">
            <label for="message">你想对TA说些什么？</label>
            <textarea id="message" rows="5" maxlength="300" required aria-describedby="message-count form-error privacy-note"></textarea>
            <small id="message-count" class="sr-only"></small>
          </div>
          <button type="button" class="text-link" id="suggest-line">随机一句</button>
        </div>
        <p id="privacy-note" class="sr-only">你的文字留在这个会话里，用来选择一张思念的意象。</p>
        <p id="form-error" class="error" role="alert"></p>
        <div class="letter-actions">
          <button class="button primary" type="submit">让思念显影</button>
          <a class="text-link" href="/preface">返回</a>
        </div>
      </form>
    </section>`;
  setWritingPrompt(main.querySelector("[data-typewriter]"), "写下一份思念", signal);
  const form = main.querySelector("form");
  const recipient = form.querySelector("#recipient");
  const message = form.querySelector("#message");
  const error = form.querySelector("#form-error");
  const count = form.querySelector("#message-count");
  recipient.value = draft.recipient;
  message.value = draft.message;
  const suggestion = form.querySelector("#suggest-line");
  const starters = [
    "今天的阳光很好，又想起你了。",
    "经过那条熟悉的路时，我放慢了脚步。",
    "有一句话，想了很久，今天想说给你听。",
    "雨停以后，我忽然想起你那把旧伞。",
    "我又路过那扇窗，灯还亮着。",
    "晚霞和我们那天看到的，很像。",
    "我记得你握住我手时的温度。",
    "今天听见一首旧歌，想起你跟着哼的样子。",
    "我还记得那天回家，门口有一盏灯。",
    "海风吹来的时候，我想和你再走一段。",
  ];
  let lastSuggestion = "";
  let remainingStarters = [...starters];
  const updateCount = () => {
    count.textContent = `${message.value.length} / 300`;
    suggestion.disabled = Boolean(message.value.trim() && message.value !== lastSuggestion);
  };
  updateCount();
  form.addEventListener("input", () => {
    draft.recipient = recipient.value;
    draft.message = message.value;
    updateCount();
    error.textContent = "";
    message.removeAttribute("aria-invalid");
    remember();
  });
  suggestion.addEventListener("click", () => {
    if (!remainingStarters.length) remainingStarters = [...starters];
    const available = remainingStarters.filter((line) => line !== lastSuggestion);
    lastSuggestion = available[Math.floor(Math.random() * available.length)];
    remainingStarters.splice(remainingStarters.indexOf(lastSuggestion), 1);
    message.value = lastSuggestion;
    message.dispatchEvent(new Event("input", { bubbles: true }));
    message.focus();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!message.value.trim()) {
      message.setAttribute("aria-invalid", "true");
      error.textContent = "写下一句想对 TA 说的话，思念就可以开始显影。";
      message.focus();
      return;
    }
    draft = { recipient: recipient.value.trim(), message: message.value.trim() };
    record = null;
    currentCanvas = undefined;
    remember();
    navigate("/develop");
  });
}

async function develop(signal) {
  setTitle("思念正在显影");
  main.innerHTML = `
    <section class="portrait revealing">
      ${thread("top")}
      ${envelopeScene()}
      <div class="development-copy" role="status" aria-live="polite">
        <h1>思念正在显影</h1>
      </div>
      <div class="development-actions"><a class="text-link" href="/create">返回文字</a></div>
      ${thread("bottom")}
    </section>`;
  const actions = main.querySelector(".development-actions");
  const status = main.querySelector(".development-copy");
  const stage = main.querySelector(".envelope-scene");
  try {
    const artworkKey = selectPhotograph(draft.message);
    const canvas = await renderArtwork(artworkKey);
    if (signal.aborted) return;
    const postcard = { ...draft, artworkKey, id: makeId(), createdAt: new Date().toISOString(), shared: false };
    const preview = stage.querySelector("canvas");
    await paintPostcard(preview, canvas, postcard, "front");
    if (signal.aborted) return;
    await openEnvelope(stage, signal);
    if (signal.aborted) return;
    record = postcard;
    currentCanvas = canvas;
    remember();
    navigate("/result", true, { canvas: preview, box: preview.getBoundingClientRect() });
  } catch {
    if (signal.aborted) return;
    status.innerHTML = "<h1>显影暂时停住了</h1><p>你写下的话还在，可以再试一次。</p>";
    const retry = document.createElement("button");
    retry.className = "button primary";
    retry.textContent = "再试一次";
    retry.addEventListener("click", showPage);
    actions.prepend(retry);
  }
}

async function result(signal, arrival) {
  setTitle("我的思念");
  main.innerHTML = `
    <section class="portrait result exhibition-result${arrival ? " arriving" : ""}">
      ${thread("top")}
      <h1 class="sr-only">你的思念已经显影</h1>
      <div class="result-visual">
        <div class="postcard-preview" aria-busy="true">
          <button type="button" class="postcard-turn" aria-label="明信片正面，翻到背面" aria-describedby="turn-hint" disabled>
            <span class="postcard-rotor">
              <span class="postcard-face postcard-front"></span>
              <span class="postcard-face postcard-back" aria-hidden="true"></span>
            </span>
          </button>
        </div>
        <p id="turn-hint" class="turn-hint">左右滑动翻面</p>
      </div>
      <div class="closing-copy">${closingCopy.map((lines) => `<p>${lines.join("<br>")}</p>`).join("")}</div>
      <div class="result-copy">
        <div class="result-actions">
          <button type="button" class="button primary" id="save-postcard">保存明信片</button>
          <button type="button" class="button" id="share">加入集体思念</button>
        </div>
        <p class="result-status" role="status"></p>
        <div class="secondary-links">
          <button type="button" class="text-link" id="start-over">记录另一份思念</button>
          <a class="text-link" href="/gallery">观看集体作品</a>
        </div>
      </div>
      ${thread("bottom")}
      <dialog id="consent" aria-labelledby="consent-title" aria-describedby="consent-description">
        <h2 id="consent-title">让这份思念加入集体思念？</h2>
        <p id="consent-description">${offlinePreview ? "离线预览会把方形意象图和匿名编号加入本次预览的图墙。" : "公开作品仅包含方形意象图和匿名作品编号。卡片上的称呼和文字留在你的设备上。"}</p>
        <p class="error" role="alert"></p>
        <div class="publish-progress" role="status" hidden>
          <span class="publish-animation" aria-hidden="true"><i></i><i></i><i></i></span>
          <span>正在把这份思念放入图墙…</span>
        </div>
        <div class="dialog-actions">
          <button type="button" class="button" id="decline" autofocus>留给自己</button>
          <button type="button" class="button primary" id="confirm">同意并加入</button>
        </div>
      </dialog>
    </section>`;

  const item = record;
  if (offlinePreview) item.shared = galleryContains(item.id);
  const preview = main.querySelector(".postcard-preview");
  const status = main.querySelector(".result-status");
  const turn = preview.querySelector(".postcard-turn");
  const front = turn.querySelector(".postcard-front");
  const back = turn.querySelector(".postcard-back");
  const share = main.querySelector("#share");
  const dialog = main.querySelector("dialog");
  const confirm = dialog.querySelector("#confirm");
  const decline = dialog.querySelector("#decline");
  const consentError = dialog.querySelector(".error");
  const progress = dialog.querySelector(".publish-progress");
  const artwork = currentCanvas ? Promise.resolve(currentCanvas) : renderArtwork(item.artworkKey).then((canvas) => {
    if (!signal.aborted) currentCanvas = canvas;
    return canvas;
  });
  const originalImage = () => artwork.then(encodePng);
  const describeCard = (canvas, which) => {
    canvas.setAttribute("role", "img");
    const description = which === "front" ? "明信片正面，一张抽象意象图与展览字标" : [
      "明信片背面",
      item.showRecipient !== false && item.recipient && `致 ${item.recipient}`,
      item.showMessage !== false && item.message,
    ].filter(Boolean).join("，");
    canvas.setAttribute("aria-label", description);
  };
  const newCard = async (which, scale) => {
    const canvas = document.createElement("canvas");
    await paintPostcard(canvas, await artwork, { ...item }, which, scale);
    describeCard(canvas, which);
    return canvas;
  };
  const markShared = () => {
    share.disabled = item.shared;
    if (item.shared) share.textContent = "已加入集体思念";
  };
  markShared();
  const beginTurn = enablePostcardTurn(turn, signal, (side) => {
    front.setAttribute("aria-hidden", String(side === "back"));
    back.setAttribute("aria-hidden", String(side === "front"));
    const opposite = side === "front" ? "背面" : "正面";
    const face = side === "front" ? front : back;
    turn.setAttribute("aria-label", `${face.firstElementChild.getAttribute("aria-label")}，翻到${opposite}`);
  });
  if (arrival) {
    describeCard(arrival.canvas, "front");
    landPostcard(preview, front, arrival);
  }
  void (async () => {
    try {
      const [frontCard, backCard] = await Promise.all([
        arrival ? arrival.canvas : newCard("front", 1),
        newCard("back", 1),
      ]);
      if (signal.aborted) return;
      if (!arrival) front.replaceChildren(frontCard);
      back.replaceChildren(backCard);
      beginTurn();
    } catch {
      if (!signal.aborted) status.textContent = "明信片暂时无法预览，可以刷新再试。";
    } finally {
      preview.setAttribute("aria-busy", "false");
    }
  })();
  const save = main.querySelector("#save-postcard");
  save.addEventListener("click", async () => {
    save.disabled = true;
    status.textContent = "正在准备 PNG…";
    try {
      const file = await encodePng(await newCard("back", 2));
      if (signal.aborted) return;
      downloadFile(file, `思念的显影-${workNumber(item.id).slice(4)}-背面.png`);
      status.textContent = "已发起下载，请查看浏览器的下载记录。";
    } catch {
      status.textContent = "图片暂时无法保存，请再试一次。";
    } finally {
      save.disabled = false;
    }
  });
  main.querySelector("#start-over").addEventListener("click", () => {
    record = null;
    currentCanvas = undefined;
    draft = emptyDraft();
    remember();
    navigate("/");
  });
  share.addEventListener("click", () => {
    consentError.textContent = "";
    dialog.showModal();
  });
  decline.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", (event) => {
    if (confirm.disabled) event.preventDefault();
  });
  confirm.addEventListener("click", async () => {
    confirm.disabled = decline.disabled = true;
    consentError.textContent = "";
    confirm.textContent = "正在加入…";
    progress.hidden = false;
    const minimum = pauseFor(reducedMotion() ? 0 : 720, signal);
    try {
      const file = await originalImage();
      await publishGalleryImage(item.id, file, signal);
      item.shared = true;
      if (record === item) remember();
      if (signal.aborted) return;
      await minimum;
      if (signal.aborted) return;
      dialog.close();
      navigate("/gallery", false, { publishedId: item.id });
    } catch {
      consentError.textContent = "这次没能加入集体思念。请检查网络后再试，或先把卡片保存下来。";
    } finally {
      confirm.disabled = decline.disabled = false;
      confirm.textContent = "同意并加入";
      progress.hidden = true;
    }
  });
}

function gallery(signal, publishedId) {
  setTitle("集体作品");
  main.innerHTML = `
    <section class="gallery frame">
      <header class="gallery-header">
        <h1 class="gallery-logo">${exhibitionMark("gallery")}</h1>
      </header>
      <p class="gallery-status" role="status" hidden></p>
      <div class="art-wall" aria-label="立体照片墙" aria-describedby="gallery-gesture" tabindex="0"><div class="floating-deck"></div></div>
      <p id="gallery-gesture" class="gallery-gesture">上下滑动浏览，点开照片</p>
      <footer class="gallery-footer"><a href="/" class="text-link gallery-back">返回首页</a></footer>
      <dialog class="gallery-viewer" aria-labelledby="gallery-photo-label">
        <figure tabindex="-1" autofocus><img alt=""><figcaption id="gallery-photo-label"></figcaption></figure>
      </dialog>
    </section>`;
  const section = main.querySelector(".gallery");
  const wall = section.querySelector(".art-wall");
  const status = section.querySelector(".gallery-status");
  const viewer = section.querySelector(".gallery-viewer");
  const viewerImage = viewer.querySelector("img");
  let focusedPrint;
  let selection = [...gallerySelections];
  let pending = false;
  let timer;
  const reel = createGalleryReel(wall, signal, (photo, card) => {
    focusedPrint = card;
    viewerImage.src = photo.imageUrl;
    viewerImage.alt = `思念意象，${photo.artworkNumber}`;
    viewer.querySelector("figcaption").textContent = photo.artworkNumber;
    viewer.showModal();
  });
  const numbered = (photos) => photos.map((photo, index) => ({
    ...photo,
    artworkNumber: `No. ${String(index + 1).padStart(4, "0")}`,
    recent: photo.id === publishedId,
  }));
  reel.show(numbered(selection));

  viewer.addEventListener("click", (event) => {
    if (event.target !== viewer) return;
    const { left, right, top, bottom } = viewer.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
      viewer.close();
    }
  }, { signal });
  viewer.addEventListener("close", () => {
    viewerImage.removeAttribute("src");
    focusedPrint?.focus({ preventScroll: true });
  }, { signal });

  const refresh = async () => {
    if (pending || signal.aborted) return;
    pending = true;
    try {
      const submissions = await readGallery(signal);
      if (signal.aborted) return;
      const own = submissions.find((photo) => photo.id === publishedId);
      const next = [...gallerySelections, ...submissions];
      const updated = next.length !== selection.length || next.some((photo, index) => photo.id !== selection[index]?.id);
      if (updated && !viewer.open) {
        const firstAppearance = own && !selection.some((photo) => photo.id === publishedId);
        selection = next;
        reel.show(numbered(next), firstAppearance ? publishedId : undefined);
      }
      status.textContent = "";
      status.hidden = true;
    } catch {
      if (!signal.aborted) {
        status.textContent = "暂时无法更新，连接恢复后会自动重试。";
        status.hidden = false;
      }
    } finally {
      pending = false;
      if (!signal.aborted && !offlinePreview) {
        clearTimeout(timer);
        timer = setTimeout(refresh, 8000);
      }
    }
  };

  window.addEventListener("online", refresh, { signal });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void refresh();
  }, { signal });
  signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  void refresh();
}

function showPage({ focus = true, arrival } = {}) {
  routeController?.abort();
  routeController = new AbortController();
  const { signal } = routeController;
  const path = currentPath();
  if (focus) window.scrollTo(0, 0);

  switch (path) {
    case "/preface":
      setTitle("长长 常常的思念");
      showPreface(main, signal);
      break;
    case "/create": create(signal); break;
    case "/develop":
      if (!draft.message) return navigate("/create", true);
      void develop(signal);
      break;
    case "/result":
      if (!record) return navigate(draft.message ? "/develop" : "/create", true);
      void result(signal, arrival);
      break;
    case "/gallery": gallery(signal, arrival?.publishedId); break;
    default:
      setTitle("");
      showOpening(main, signal, () => navigate("/preface", true));
  }
  if (offlinePreview) {
    main.querySelectorAll("a[href^='/']").forEach((link) => {
      link.setAttribute("href", "#" + link.getAttribute("href"));
    });
  }
  if (focus) main.focus({ preventScroll: true });
}

document.addEventListener("click", (event) => {
  const link = event.target.closest("a[href^='/'], a[href^='#/']");
  if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const path = link.getAttribute("href").replace(/^#/, "");
  if (path !== currentPath()) navigate(path);
});
document.querySelector(".skip-link").addEventListener("click", (event) => {
  event.preventDefault();
  main.focus();
  main.scrollIntoView();
});
window.addEventListener("popstate", () => showPage());
const isReload = performance.getEntriesByType("navigation")[0]?.type === "reload";
if (isReload || currentPath() === "/preface") {
  history.replaceState({}, "", offlinePreview ? "#/" : "/");
}
showPage({ focus: false });
